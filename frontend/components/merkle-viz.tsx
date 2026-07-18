"use client";

// Minimal animated Merkle tree: 4 leaf commitments -> 2 nodes -> root.
// `leaves` and `root` are decimal field strings (truncated for display).
const short = (s: string) => (s ? `${s.slice(0, 6)}…` : "·");

export function MerkleViz({ leaves, root }: { leaves: string[]; root: string }) {
  const L = leaves.length === 4 ? leaves : ["", "", "", ""];
  const node = (x: number, y: number, label: string, kind: "leaf" | "mid" | "root") => (
    <g key={`${x}-${y}-${kind}`} className="merkle-node">
      <rect
        x={x - 44}
        y={y - 14}
        width={88}
        height={28}
        rx={6}
        className={
          kind === "root" ? "fill-foreground/10 stroke-foreground" : "fill-muted stroke-border"
        }
        strokeWidth={1}
      />
      <text x={x} y={y + 4} textAnchor="middle" className="fill-foreground text-[10px] font-mono">
        {short(label)}
      </text>
    </g>
  );
  const edge = (x1: number, y1: number, x2: number, y2: number, i: number) => (
    <line key={`e${i}`} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-border" strokeWidth={1} />
  );
  const lx = [70, 190, 310, 430];
  const mx = [130, 370];
  return (
    <svg viewBox="0 0 500 230" className="w-full max-w-xl">
      {/* edges */}
      {edge(mx[0], 70, lx[0], 180, 0)}
      {edge(mx[0], 70, lx[1], 180, 1)}
      {edge(mx[1], 70, lx[2], 180, 2)}
      {edge(mx[1], 70, lx[3], 180, 3)}
      {edge(250, 30, mx[0], 56, 4)}
      {edge(250, 30, mx[1], 56, 5)}
      {/* nodes */}
      {node(250, 30, root, "root")}
      {node(mx[0], 70, "node₀", "mid")}
      {node(mx[1], 70, "node₁", "mid")}
      {L.map((l, i) => node(lx[i], 188, l, "leaf"))}
      <text x={250} y={222} textAnchor="middle" className="fill-muted-foreground text-[10px]">
        commitments → batch root (amounts never appear)
      </text>
    </svg>
  );
}
