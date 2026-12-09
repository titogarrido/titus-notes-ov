use crate::transcriber::LiveMsg;
use serde_json::{json, Value};
use std::{
    fs,
    hash::{Hash, Hasher},
    io::{BufRead, BufReader, Write},
    os::unix::fs::PermissionsExt,
    process::{Child, Command, Stdio},
    sync::mpsc::{self, Receiver, RecvTimeoutError},
    thread,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};

fn command(app: &AppHandle, operation: &str, locale: &str) -> Result<Command, String> {
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&cache).map_err(|e| e.to_string())?;
    let bytes = include_bytes!(concat!(env!("OUT_DIR"), "/titus-apple"));
    let mut hash = std::collections::hash_map::DefaultHasher::new();
    bytes.hash(&mut hash);
    let path = cache.join(format!("titus-apple-{:x}", hash.finish()));
    if !fs::metadata(&path).is_ok_and(|m| m.len() == bytes.len() as u64) {
        let mut tmp = tempfile::NamedTempFile::new_in(&cache).map_err(|e| e.to_string())?;
        tmp.write_all(bytes).map_err(|e| e.to_string())?;
        tmp.as_file()
            .set_permissions(fs::Permissions::from_mode(0o700))
            .map_err(|e| e.to_string())?;
        tmp.persist(&path).map_err(|e| e.to_string())?;
    }
    let mut cmd = Command::new(path);
    cmd.args([operation, locale])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped());
    Ok(cmd)
}

fn response(bytes: &[u8]) -> Result<Value, String> {
    let value: Value = serde_json::from_slice(bytes)
        .map_err(|_| "O serviço Apple não respondeu. Verifique se o macOS é 26 ou posterior.")?;
    if let Some(error) = value["error"].as_str() {
        return Err(error.to_owned());
    }
    Ok(value)
}

#[tauri::command]
pub async fn apple_service(
    app: AppHandle,
    operation: String,
    locale: String,
    prompt: Option<String>,
) -> Result<Value, String> {
    if !matches!(
        operation.as_str(),
        "model" | "summary" | "compress" | "speech" | "install"
    ) {
        return Err("Operação inválida.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut child = command(&app, &operation, &locale)?
            .spawn()
            .map_err(|e| e.to_string())?;
        // The helper may reject the locale before reading a long prompt. Preserve its error.
        let write = child
            .stdin
            .take()
            .unwrap()
            .write_all(prompt.as_deref().unwrap_or_default().as_bytes());
        let output = child.wait_with_output().map_err(|e| e.to_string())?;
        let result = response(&output.stdout)?;
        write.map_err(|e| e.to_string())?;
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(serde::Deserialize)]
struct Segment {
    start: f32,
    end: f32,
    text: String,
    #[serde(rename = "final")]
    confirmed: bool,
}

// Read stdout concurrently with PCM writes. A full pipe must never stall the recorder.
struct Speech {
    child: Child,
    events: Receiver<Result<Segment, String>>,
}

impl Drop for Speech {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Speech {
    fn start(app: &AppHandle, locale: &str, live: bool) -> Result<Self, String> {
        let mut child = command(app, if live { "live" } else { "batch" }, locale)?
            .spawn()
            .map_err(|e| e.to_string())?;
        let stdout = child.stdout.take().unwrap();
        let (tx, events) = mpsc::channel();
        thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let event = line
                    .map_err(|e| e.to_string())
                    .and_then(|s| response(s.as_bytes()))
                    .and_then(|v| serde_json::from_value(v).map_err(|e| e.to_string()));
                if tx.send(event).is_err() {
                    break;
                }
            }
        });
        Ok(Self { child, events })
    }

    fn feed(&mut self, samples: &[f32]) -> Result<(), String> {
        let pcm: Vec<u8> = samples
            .iter()
            .flat_map(|v| ((v.clamp(-1., 1.) * 32767.) as i16).to_le_bytes())
            .collect();
        if self.child.stdin.as_mut().unwrap().write_all(&pcm).is_err() {
            self.finish(|_| {}, || false)?;
            return Err("Apple Speech interrompeu a leitura do áudio.".into());
        }
        Ok(())
    }

    fn drain(&mut self, mut emit: impl FnMut(Segment)) -> Result<(), String> {
        loop {
            match self.events.try_recv() {
                Ok(event) => emit(event?),
                Err(mpsc::TryRecvError::Empty) => return Ok(()),
                Err(mpsc::TryRecvError::Disconnected) => {
                    return Err("Apple Speech foi interrompido.".into())
                }
            }
        }
    }

    fn finish(
        &mut self,
        mut emit: impl FnMut(Segment),
        cancelled: impl Fn() -> bool,
    ) -> Result<(), String> {
        drop(self.child.stdin.take());
        loop {
            if cancelled() {
                return Err("Transcrição cancelada.".into());
            }
            match self.events.recv_timeout(Duration::from_millis(100)) {
                Ok(event) => emit(event?),
                Err(RecvTimeoutError::Timeout) => continue,
                Err(RecvTimeoutError::Disconnected) => break,
            }
        }
        if !self.child.wait().map_err(|e| e.to_string())?.success() {
            return Err("Apple Speech não conseguiu finalizar a transcrição.".into());
        }
        Ok(())
    }
}

pub fn batch(
    app: &AppHandle,
    locale: &str,
    samples: &[f32],
    cancelled: impl Fn() -> bool,
    mut progress: impl FnMut(f32),
) -> Result<Vec<(f32, String)>, String> {
    if samples.is_empty() {
        return Ok(vec![]);
    }
    let mut speech = Speech::start(app, locale, false)?;
    let mut segments = vec![];
    let mut collect = |s: Segment| {
        progress(s.end);
        if s.confirmed && !s.text.is_empty() {
            segments.push((s.start, s.text));
        }
    };
    for chunk in samples.chunks(8000) {
        if cancelled() {
            return Err("Transcrição cancelada.".into());
        }
        speech.drain(&mut collect)?;
        speech.feed(chunk)?;
    }
    speech.finish(collect, cancelled)?;
    Ok(segments)
}

pub fn live(
    app: &AppHandle,
    note: &str,
    session: &str,
    locale: &str,
    labeled: bool,
    rx: Receiver<LiveMsg>,
) -> Result<(), String> {
    let mut mic = Speech::start(app, locale, true)?;
    let mut sys = if labeled {
        Some(Speech::start(app, locale, true)?)
    } else {
        None
    };
    let send = |speaker: Option<&str>, s: Segment| {
        let _ = app.emit(
            "transcription-live",
            json!({"noteId":note, "session":session, "speaker":speaker,
            "start":s.start, "text":s.text, "partial":!s.confirmed}),
        );
    };
    let local = |s| send(labeled.then_some("Você"), s);
    let remote = |s| send(Some("Outros"), s);
    loop {
        mic.drain(local)?;
        if let Some(sys) = &mut sys {
            sys.drain(remote)?;
        }
        match rx.recv_timeout(Duration::from_millis(50)) {
            Ok(LiveMsg::Mic(v)) => mic.feed(&v)?,
            Ok(LiveMsg::Sys(v)) => {
                if let Some(sys) = &mut sys {
                    sys.feed(&v)?;
                }
            }
            Ok(LiveMsg::Finish) => break,
            Ok(LiveMsg::Abort) | Err(RecvTimeoutError::Disconnected) => return Ok(()),
            Err(RecvTimeoutError::Timeout) => (),
        }
    }
    if let Some(sys) = &mut sys {
        drop(sys.child.stdin.take());
    }
    mic.finish(local, || false)?;
    if let Some(sys) = &mut sys {
        sys.finish(remote, || false)?;
    }
    Ok(())
}
