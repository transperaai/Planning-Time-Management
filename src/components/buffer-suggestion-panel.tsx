import { getBufferSuggestion } from "@/lib/buffer-tuning";
import { bufferSuggestionSentence, notEnoughSentence } from "@/planning-engine";
import { BufferSuggestionCard } from "./buffer-suggestion";

/** Shows the Buffer suggestion when there is one; a quiet note when there isn't enough data yet. */
export async function BufferSuggestionPanel({ ownerId }: { ownerId: string }) {
  const s = await getBufferSuggestion(ownerId);
  // Always the same component, so its "Buffer updated" note survives the refresh after accepting.
  return (
    <BufferSuggestionCard
      sentence={s.kind === "suggest" ? bufferSuggestionSentence(s) : null}
      note={s.kind === "not-enough" ? notEnoughSentence(s) : null}
    />
  );
}
