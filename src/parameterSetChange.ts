/**
 * 偵測 H.264 串流中途換了 SPS（Sequence Parameter Set）。
 *
 * 裝置端的 VD 旋轉後，`/mirror/h264/{displayId}` 在同一條連線上以新尺寸重開 encoder，新的解析度只寫在新
 * 的 SPS 裡。JMuxer 只採用第一組 SPS，沿用舊的解碼設定會把新尺寸的影格解壞，所以 SPS 一變就要先
 * `reset()`。裝置端在每個關鍵影格前都重送同一組 SPS，只比位元組就分得出「重送」與「換了」。
 *
 * 每條連線用一個新的實例：連線開始時 webview 已經 reset 過，第一組 SPS 不算換。
 */
export class ParameterSetChangeDetector {
  private last: Uint8Array | undefined;

  /** [frame] 是一個 WebSocket 訊息（Annex B，可能含多個 NAL unit）。帶著與上一組不同的 SPS 時回傳 true。 */
  changedBy(frame: Uint8Array): boolean {
    let changed = false;
    for (const sps of sequenceParameterSets(frame)) {
      if (this.last !== undefined && !sameBytes(this.last, sps)) changed = true;
      this.last = sps;
    }
    return changed;
  }
}

const NAL_TYPE_SPS = 7;

/** [stream] 裡每個 SPS NAL unit（含 NAL header，不含 start code）。 */
function sequenceParameterSets(stream: Uint8Array): Uint8Array[] {
  const starts: number[] = [];
  for (let i = 0; i + 2 < stream.length; i++) {
    if (stream[i] === 0 && stream[i + 1] === 0 && stream[i + 2] === 1) {
      starts.push(i + 3);
      i += 2;
    }
  }
  const units: Uint8Array[] = [];
  starts.forEach((start, index) => {
    if (start >= stream.length || (stream[start] & 0x1f) !== NAL_TYPE_SPS) return;
    let end = index + 1 < starts.length ? starts[index + 1] - 3 : stream.length;
    // 4 位元組 start code 前面多的那個 0 屬於下一個 start code。
    while (end > start && stream[end - 1] === 0) end--;
    units.push(stream.subarray(start, end));
  });
  return units;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
