// Each channel finalizes independently. Reorder only this session's suffix,
// leaving existing notes and any manual replacement intact.
export class LiveTranscript {
  private lines: { start: number; line: string }[] = [];
  private suffix = "";

  append(previous: string, start: number, line: string): string {
    let prefix = previous;
    if (this.suffix && previous.endsWith(this.suffix)) {
      prefix = previous.slice(0, -this.suffix.length).replace(/\n\n$/, "");
    } else if (this.suffix) {
      this.lines = [];
    }
    this.lines.push({ start, line });
    this.lines.sort((a, b) => a.start - b.start);
    this.suffix = this.lines.map(t => t.line).join("\n\n");
    return prefix ? prefix + "\n\n" + this.suffix : this.suffix;
  }
}
