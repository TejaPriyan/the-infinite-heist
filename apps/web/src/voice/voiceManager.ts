type TranscriptCallback = (transcript: string) => void;

export class VoiceManager {
  private recognition: any = null;
  public isSupported = false;
  public isListening = false;
  public micPermissionState: 'PROMPT' | 'GRANTED' | 'DENIED' | 'UNSUPPORTED' = 'PROMPT';
  private localStream: MediaStream | null = null;

  constructor(private onTranscript: TranscriptCallback) {
    if (typeof window !== 'undefined') {
      const SpeechRec =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        this.isSupported = true;
        this.recognition = new SpeechRec();
        this.recognition.continuous = true;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event: any) => {
          const last = event.results[event.results.length - 1];
          if (last && last.isFinal) {
            const text = String(last[0].transcript || '').trim();
            if (text.length > 2) {
              this.onTranscript(text);
            }
          }
        };

        this.recognition.onerror = () => {
          this.isListening = false;
        };
      } else {
        this.micPermissionState = 'UNSUPPORTED';
      }
    }
  }

  public async requestMicrophone(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micPermissionState = 'UNSUPPORTED';
      return false;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.micPermissionState = 'GRANTED';
      return true;
    } catch {
      this.micPermissionState = 'DENIED';
      return false;
    }
  }

  public startTranscription(): void {
    if (!this.isSupported || this.isListening) return;
    try {
      this.recognition.start();
      this.isListening = true;
    } catch {
      this.isListening = false;
    }
  }

  public stopTranscription(): void {
    if (!this.isSupported || !this.isListening) return;
    try {
      this.recognition.stop();
    } catch {
      // Ignore stop errors
    }
    this.isListening = false;
  }

  public cleanup(): void {
    this.stopTranscription();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }
}
