export type SttState = "off" | "starting" | "listening" | "paused" | "stopping";

export interface SttMessage {
  type: string;
  model?: string;
  message?: string;
  count?: number;
  speaking?: boolean;
  text?: string;
  language?: string;
  audio_s?: number;
  took_s?: number;
}

export class SttClient {
  state: SttState;
  constructor(options: {
    url: string;
    onState?: (state: SttState) => void;
    onMessage?: (message: SttMessage) => void;
    onLevel?: (level: number) => void;
    onError?: (message: string) => void;
  });
  start(): Promise<void>;
  stop(): void;
  clear(): void;
  setLanguage(value: string): void;
  close(): void;
}
