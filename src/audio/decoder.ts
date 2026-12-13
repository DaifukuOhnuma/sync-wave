import type { OggOpusDecodedAudio } from "ogg-opus-decoder";
export class Decoder {
  worker = new Worker(new URL("./decode.worker.ts", import.meta.url), { type: "module" });
  waiting = new Map<string, { resolve: (r: OggOpusDecodedAudio) => void; reject: (e: Error) => void }>();
  constructor() {
    this.worker.onmessage = ({ data: { id, result, error } }) => {
      const p = this.waiting.get(id);
      if (error) p?.reject(Error(error));
      else p?.resolve(result);
      this.waiting.delete(id);
    };
    this.worker.onerror = (e) => this.free(e.message);
  }
  decodeFile(id: string, data: ArrayBuffer) {
    return new Promise<OggOpusDecodedAudio>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, data }, [data]);
    });
  }
  free(reason = "cancelled") {
    this.worker.terminate();
    for (const job of this.waiting.values()) job.reject(Error(reason));
    this.waiting.clear();
  }
}
