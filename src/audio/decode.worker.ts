import { OggOpusDecoder } from "ogg-opus-decoder";
const decoder = new OggOpusDecoder();
let queue = decoder.ready;
self.onmessage = ({ data: { id, data } }) => {
  queue = queue
    .then(async () => {
      const result = await decoder.decodeFile(new Uint8Array(data));
      self.postMessage({ id, result }, { transfer: result.channelData.map((x) => x.buffer) });
    })
    .catch((e) => self.postMessage({ id, error: String(e) }));
};
