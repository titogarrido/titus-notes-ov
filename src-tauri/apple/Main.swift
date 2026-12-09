import AVFoundation
import Foundation
import FoundationModels
import Speech

// stdin carries either a UTF-8 prompt or mono 16 kHz signed PCM. Only stdout
// carries protocol messages. Never put meeting content on the command line.
private func send(_ fields: [String: Any]) throws {
    var data = try JSONSerialization.data(withJSONObject: fields)
    data.append(10)
    try FileHandle.standardOutput.write(contentsOf: data)
}

private struct Failure: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

private struct Message: Decodable { let role: String; let content: String }

@main
struct AppleServices {
    static func main() async {
        do {
            guard #available(macOS 26, *) else { throw Failure("Requer macOS 26 ou posterior.") }
            let args = CommandLine.arguments
            guard args.count == 3 else { throw Failure("Comando inválido.") }
            try await run(args[1], Locale(identifier: args[2]))
        } catch {
            try? send(["error": error.localizedDescription])
            exit(1)
        }
    }

    @available(macOS 26, *)
    static func run(_ command: String, _ locale: Locale) async throws {
        if ["model", "summary", "compress", "chat"].contains(command) {
            let model = SystemLanguageModel.default
            switch model.availability {
            case .available: break
            case .unavailable(.appleIntelligenceNotEnabled):
                throw Failure("Ative Apple Intelligence nos Ajustes do Sistema.")
            case .unavailable(.deviceNotEligible):
                throw Failure("Este Mac não é compatível com Apple Intelligence.")
            case .unavailable(.modelNotReady):
                throw Failure("O modelo ainda está sendo preparado pelo macOS. Tente novamente em alguns minutos.")
            default: throw Failure("Apple Intelligence indisponível neste Mac.")
            }
            guard model.supportsLocale(locale) else { throw Failure("Idioma indisponível no Apple Intelligence.") }
            if command == "model" { return try send(["ready": true]) }
            var prompt = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
            do {
                let session: LanguageModelSession
                if command == "chat" {
                    let messages = try JSONDecoder().decode([Message].self, from: Data(prompt.utf8))
                    guard let last = messages.last, last.role == "user" else { throw Failure("O chat precisa terminar com uma pergunta.") }
                    var entries: [Transcript.Entry] = []
                    let instructions = messages.filter { $0.role == "system" }.map { $0.content }.joined(separator: "\n\n")
                    if !instructions.isEmpty {
                        entries.append(.instructions(.init(segments: [.text(.init(content: instructions))], toolDefinitions: [])))
                    }
                    for message in messages.dropLast() {
                        let segments: [Transcript.Segment] = [.text(.init(content: message.content))]
                        switch message.role {
                        case "user": entries.append(.prompt(.init(segments: segments)))
                        case "assistant": entries.append(.response(.init(assetIDs: [], segments: segments)))
                        case "system": break
                        default: throw Failure("Papel inválido no histórico do chat.")
                        }
                    }
                    session = LanguageModelSession(model: model, transcript: Transcript(entries: entries))
                    prompt = last.content
                } else {
                    session = LanguageModelSession(model: model)
                }
                let options = GenerationOptions(temperature: 0.1, maximumResponseTokens: command == "compress" ? 400 : nil)
                let response = try await session.respond(to: prompt, options: options)
                let text = response.content.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !text.isEmpty else { throw Failure("Apple Intelligence retornou uma resposta vazia.") }
                try send(["text": text])
            } catch LanguageModelSession.GenerationError.exceededContextWindowSize {
                try send(["overflow": true])
            } catch {
                #if canImport(FoundationModels, _version: 2.0)
                if #available(macOS 27, *), let failure = error as? LanguageModelError,
                   case .contextSizeExceeded = failure {
                    return try send(["overflow": true])
                }
                #else
                // A binary built with SDK 26 can receive the new enum on macOS 27.
                // Inspect its case without depending on the localized error text.
                if #available(macOS 27, *),
                   (error as NSError).domain == "FoundationModels.LanguageModelError",
                   Mirror(reflecting: error).children.first?.label == "contextSizeExceeded" {
                    return try send(["overflow": true])
                }
                #endif
                throw error
            }
            return
        }

        guard SpeechTranscriber.isAvailable else { throw Failure("Apple Speech indisponível neste Mac.") }
        let supported = await SpeechTranscriber.supportedLocale(equivalentTo: locale)
        if command == "speech" {
            let locales = await SpeechTranscriber.supportedLocales.map { $0.identifier.replacingOccurrences(of: "_", with: "-") }.sorted()
            let installed = await SpeechTranscriber.installedLocales
            return try send(["locales": locales, "supported": supported != nil,
                             "ready": supported.map { installed.contains($0) } ?? false])
        }
        guard let supported else { throw Failure("Selecione um idioma disponível em Configurações → Transcrição local.") }
        let transcriber = SpeechTranscriber(locale: supported, transcriptionOptions: [],
            reportingOptions: command == "live" ? [.volatileResults, .fastResults] : [], attributeOptions: [])
        if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
            guard command == "install" else {
                throw Failure("Baixe o idioma do Apple Speech em Configurações → Transcrição local.")
            }
            try await request.downloadAndInstall()
        }
        if command == "install" { return try send(["ready": true]) }
        try await transcribe(transcriber)
    }

    @available(macOS 26, *)
    static func transcribe(_ transcriber: SpeechTranscriber) async throws {
        let analyzer = SpeechAnalyzer(modules: [transcriber])
        guard let format = await transcriber.availableCompatibleAudioFormats.first(where: {
            $0.sampleRate == 16000 && $0.channelCount == 1 && $0.commonFormat == .pcmFormatInt16
        }) else { throw Failure("Apple Speech não oferece áudio mono de 16 kHz para este idioma.") }
        try await analyzer.prepareToAnalyze(in: format)
        let results = Task {
            for try await result in transcriber.results {
                try send(["start": result.range.start.seconds, "end": result.range.end.seconds,
                          "text": String(result.text.characters).trimmingCharacters(in: .whitespacesAndNewlines),
                          "final": result.isFinal])
            }
        }
        // Pull from the pipe on demand so even a long imported file stays bounded.
        let input = AsyncThrowingStream<AnalyzerInput, Error>(unfolding: {
            let data = try await withCheckedThrowingContinuation { (c: CheckedContinuation<Data, Error>) in
                DispatchQueue.global().async {
                    do {
                        var bytes = FileHandle.standardInput.availableData
                        if bytes.count % 2 != 0 {
                            guard let tail = try FileHandle.standardInput.read(upToCount: 1), !tail.isEmpty else {
                                throw Failure("Amostra de áudio incompleta.")
                            }
                            bytes.append(tail)
                        }
                        c.resume(returning: bytes)
                    } catch { c.resume(throwing: error) }
                }
            }
            if data.isEmpty { return nil }
            let frames = AVAudioFrameCount(data.count / 2)
            guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames),
                  let samples = buffer.int16ChannelData else { throw Failure("Falha ao preparar áudio.") }
            buffer.frameLength = frames
            data.copyBytes(to: UnsafeMutableRawBufferPointer(start: samples[0], count: data.count))
            return AnalyzerInput(buffer: buffer)
        })
        if let end = try await analyzer.analyzeSequence(input) {
            try await analyzer.finalizeAndFinish(through: end)
        } else {
            await analyzer.cancelAndFinishNow()
            _ = try? await results.value
            return
        }
        try await results.value
    }
}
