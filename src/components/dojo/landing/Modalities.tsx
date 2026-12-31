import { useReducedMotion } from "framer-motion";

// Faixa de modalidades rolando (marquee). As duas linhas andam em sentidos opostos e param no hover; quem pede menos
// movimento no sistema vê a lista parada. O texto fica todo no HTML (SEO).
const ROW_1 = ["Jiu-Jitsu", "Judô", "Muay Thai", "Karatê", "Taekwondo", "Boxe", "MMA", "Capoeira"];
const ROW_2 = [
  "Kung Fu",
  "Krav Maga",
  "Kickboxing",
  "Luta Livre",
  "Wrestling",
  "Hapkido",
  "Aikido",
  "Jiu-Jitsu infantil",
];

function Row({
  items,
  reverse = false,
  still,
}: {
  items: string[];
  reverse?: boolean;
  still: boolean;
}) {
  const list = [...items, ...items];
  return (
    <div className="group relative flex overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <ul
        className={`flex shrink-0 gap-3 pr-3 ${still ? "flex-wrap justify-center" : reverse ? "animate-[dojo-marquee_38s_linear_infinite_reverse] group-hover:[animation-play-state:paused]" : "animate-[dojo-marquee_38s_linear_infinite] group-hover:[animation-play-state:paused]"}`}
      >
        {(still ? items : list).map((m, i) => (
          <li
            key={`${m}-${i}`}
            aria-hidden={!still && i >= items.length ? true : undefined}
            className="whitespace-nowrap rounded-full border border-black/10 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111]/80 shadow-sm"
          >
            {m}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Modalities() {
  const still = Boolean(useReducedMotion());
  return (
    <section
      aria-labelledby="modalidades-titulo"
      className="overflow-hidden bg-[#f6f6f7] px-0 py-14 md:py-20"
    >
      <div className="mx-auto max-w-3xl px-4 text-center">
        <h2
          id="modalidades-titulo"
          className="text-2xl font-black tracking-tight text-[#111111] md:text-3xl"
        >
          Feito para todas as artes marciais.
        </h2>
        <p className="mt-3 text-base text-[#111111]/60">
          Faixas, graus, kyu e dan, exames e terminologia configurados para cada modalidade que a
          sua academia ensina.
        </p>
      </div>
      <style>{`@keyframes dojo-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }`}</style>
      <div className="mt-8 space-y-3">
        <Row items={ROW_1} still={still} />
        <Row items={ROW_2} reverse still={still} />
      </div>
    </section>
  );
}
