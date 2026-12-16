import { FlaskConical } from "lucide-react";

export function DemoBanner() {
  return (
    <div role="status" className="flex items-center justify-center gap-2 border-b border-demo-line bg-demo px-6 py-2 text-center text-sm">
      <FlaskConical size={15} aria-hidden className="text-[#a07a1a]" />
      Demo mode: nothing here touches your real calendar.
    </div>
  );
}
