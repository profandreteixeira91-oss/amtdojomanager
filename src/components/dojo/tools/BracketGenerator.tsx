import { useMemo, useState, type ReactNode } from "react";
import { Check, Eraser, Medal, Printer, Shuffle, Swords } from "lucide-react";

import {
  BRACKET_LIMITS,
  THIRD_PLACE_ID,
  buildBracket,
  chooseWinner,
  firstRoundTeamClashes,
  parseAthletes,
  resolveBracket,
  roundName,
  type Athlete,
  type Bracket,
  type Match,
  type Side,
  type Winners,
} from "@/lib/dojo/bracket-calculator";

// Gerador de Chaves (ferramenta pública): tudo roda no navegador e nada é salvo nem enviado.

const PLACEHOLDER =
  "Ana Souza - Equipe Leão\nBruno Lima - Equipe Tigre\nCarla Dias - Equipe Leão\nDiego Alves\nEduardo Reis - Equipe Tigre";

const cryptoRandom = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

type Generated = { athletes: Athlete[]; bracket: Bracket; source: string };

export function BracketGenerator() {
  const [eventName, setEventName] = useState("");
  const [category, setCategory] = useState("");
  const [text, setText] = useState("");
  const [shuffleOrder, setShuffleOrder] = useState(true);
  const [separateTeams, setSeparateTeams] = useState(true);
  const [thirdPlaceMatch, setThirdPlaceMatch] = useState(false);
  const [generated, setGenerated] = useState<Generated | null>(null);
  const [winners, setWinners] = useState<Winners>({});
  const [error, setError] = useState("");

  const preview = useMemo(() => parseAthletes(text), [text]);
  const hasTeams = preview.some((athlete) => athlete.team);
  const tooMany =
    text.split(/\r?\n/).filter((line) => line.trim()).length > BRACKET_LIMITS.maxAthletes;

  const generate = () => {
    if (preview.length < BRACKET_LIMITS.minAthletes) {
      setError("Digite pelo menos 2 atletas, um por linha.");
      return;
    }
    if (
      generated &&
      Object.keys(winners).length > 0 &&
      !window.confirm("Gerar a chave de novo apaga os resultados marcados. Continuar?")
    ) {
      return;
    }
    setError("");
    setGenerated({
      athletes: preview,
      bracket: buildBracket(preview, {
        shuffle: shuffleOrder,
        separateTeams: separateTeams && hasTeams,
        random: cryptoRandom,
      }),
      source: text,
    });
    setWinners({});
  };

  return (
    <div className="space-y-8">
      <section
        className="rounded-3xl border border-black/10 bg-[#FAFAFA] p-5 print:hidden md:p-8"
        aria-labelledby="bracket-form"
      >
        <h2 id="bracket-form" className="text-xl font-bold tracking-tight md:text-2xl">
          Atletas e opções
        </h2>
        <p className="mt-1 text-sm text-[#111111]/60">
          Um atleta por linha. Para separar colegas de equipe, escreva a equipe depois de um traço:
          “Ana Souza - Equipe Leão”.
        </p>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_20rem]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="bracket-athletes" className="text-sm font-medium">
              Atletas{" "}
              <span className="font-normal text-[#111111]/55">
                (de 2 a {BRACKET_LIMITS.maxAthletes})
              </span>
            </label>
            <textarea
              id="bracket-athletes"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={PLACEHOLDER}
              rows={10}
              spellCheck={false}
              className="min-h-56 w-full rounded-xl border border-black/15 bg-white p-3 text-base outline-none focus:ring-2 focus:ring-[#C1121F]/40"
            />
            <p className="text-xs text-[#111111]/55" aria-live="polite">
              {preview.length} atleta{preview.length === 1 ? "" : "s"}
              {hasTeams &&
                ` · ${new Set(preview.map((a) => a.team.toLocaleLowerCase("pt-BR")).filter(Boolean)).size} equipes`}
              {tooMany && ` · só os ${BRACKET_LIMITS.maxAthletes} primeiros entram na chave`}
            </p>
          </div>

          <div className="space-y-4">
            <TextField
              id="bracket-event"
              label="Nome do evento (opcional)"
              value={eventName}
              onChange={setEventName}
              placeholder="Ex.: Seletiva interna 2026"
            />
            <TextField
              id="bracket-category"
              label="Categoria (opcional)"
              value={category}
              onChange={setCategory}
              placeholder="Ex.: Faixa azul · adulto · leve"
            />
            <Toggle
              checked={shuffleOrder}
              onChange={setShuffleOrder}
              label="Sortear a ordem"
              hint="Desligado, a ordem digitada vira a ordem dos cabeças de chave."
            />
            <Toggle
              checked={separateTeams && hasTeams}
              onChange={setSeparateTeams}
              disabled={!hasTeams}
              label="Separar colegas de equipe na 1ª rodada"
              hint={
                hasTeams ? "Sempre que a lista permitir." : "Informe as equipes na lista para usar."
              }
            />
            <Toggle
              checked={thirdPlaceMatch}
              onChange={setThirdPlaceMatch}
              label="Disputa de 3º lugar"
              hint="Desligado, os dois perdedores das semifinais ficam em 3º."
            />
          </div>
        </div>

        {error && <p className="mt-4 text-sm font-medium text-[#C1121F]">{error}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={generate}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#C1121F] px-6 font-bold text-white transition-colors hover:bg-[#a30f1a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#C1121F]/30"
          >
            {generated ? (
              <Shuffle className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Swords className="h-5 w-5" aria-hidden="true" />
            )}
            {generated ? "Gerar de novo" : "Gerar a chave"}
          </button>
          {generated && generated.source !== text && (
            <p className="text-sm text-[#111111]/60">
              A lista mudou: gere a chave de novo para atualizar.
            </p>
          )}
        </div>
      </section>

      {generated && (
        <BracketView
          generated={generated}
          winners={winners}
          thirdPlaceMatch={thirdPlaceMatch}
          eventName={eventName}
          category={category}
          separateTeams={separateTeams && generated.athletes.some((a) => a.team)}
          onChoose={(id, side, totalRounds) =>
            setWinners((current) => chooseWinner(current, id, side, totalRounds))
          }
          onClear={() => setWinners({})}
        />
      )}
    </div>
  );
}

function BracketView({
  generated,
  winners,
  thirdPlaceMatch,
  eventName,
  category,
  separateTeams,
  onChoose,
  onClear,
}: {
  generated: Generated;
  winners: Winners;
  thirdPlaceMatch: boolean;
  eventName: string;
  category: string;
  separateTeams: boolean;
  onChoose: (id: string, side: Side, totalRounds: number) => void;
  onClear: () => void;
}) {
  const { athletes, bracket } = generated;
  const resolved = resolveBracket(bracket, winners, thirdPlaceMatch);
  const totalRounds = resolved.rounds.length;
  const byes = bracket.size - athletes.length;
  const clashes = separateTeams ? firstRoundTeamClashes(bracket, athletes) : 0;

  // Numeração das lutas para a mesa: rodada a rodada, a disputa de 3º antes da final; lutas com bye não contam.
  const numbers = new Map<string, number>();
  const ordered = [
    ...resolved.rounds.slice(0, -1).flat(),
    ...(resolved.thirdPlace ? [resolved.thirdPlace] : []),
    ...resolved.rounds[totalRounds - 1],
  ];
  for (const match of ordered) if (!match.bye) numbers.set(match.id, numbers.size + 1);

  const choose = (match: Match, side: Side) => onChoose(match.id, side, totalRounds);

  return (
    <section
      aria-labelledby="bracket-title"
      className="rounded-3xl border border-black/10 bg-white p-5 print:rounded-none print:border-0 print:p-0 md:p-8"
    >
      <style>{"@page { size: A4 landscape; margin: 10mm; }"}</style>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="bracket-title" className="text-xl font-bold tracking-tight md:text-2xl">
            {eventName.trim() || "Chave de lutas"}
          </h2>
          {category.trim() && (
            <p className="mt-0.5 font-semibold text-[#C1121F]">{category.trim()}</p>
          )}
          <p className="mt-1 text-sm text-[#111111]/60">
            {athletes.length} atletas · chave de {bracket.size}
            {byes > 0 && ` · ${byes} passa${byes === 1 ? "" : "m"} direto na 1ª rodada`}
            {separateTeams &&
              (clashes === 0
                ? " · nenhum confronto entre colegas de equipe na 1ª rodada"
                : ` · ${clashes} luta${clashes === 1 ? "" : "s"} entre colegas na 1ª rodada (inevitável com esta lista)`)}
          </p>
          <p className="mt-1 text-xs text-[#111111]/50 print:hidden">
            Clique no nome do vencedor de cada luta. Clique de novo para desfazer.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <ToolbarButton onClick={() => window.print()} icon={<Printer className="h-4 w-4" />}>
            Imprimir ou salvar PDF
          </ToolbarButton>
          <ToolbarButton
            onClick={onClear}
            disabled={Object.keys(winners).length === 0}
            icon={<Eraser className="h-4 w-4" />}
          >
            Limpar resultados
          </ToolbarButton>
        </div>
      </div>

      <div className="mt-6 overflow-x-auto pb-2 print:overflow-visible">
        <div className="flex min-w-max gap-6">
          {resolved.rounds.map((matches, round) => {
            const last = round === totalRounds - 1;
            const pairs = last
              ? [matches]
              : Array.from({ length: matches.length / 2 }, (_, i) =>
                  matches.slice(i * 2, i * 2 + 2),
                );
            return (
              <div key={round} className="flex w-56 shrink-0 flex-col">
                <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-[#111111]/55">
                  {roundName(round, totalRounds)}
                </p>
                <div className="flex flex-1 flex-col">
                  {pairs.map((pair, pairIndex) => (
                    <div key={pairIndex} className="relative flex flex-1 flex-col">
                      {pair.map((match) => (
                        <div key={match.id} className="flex flex-1 items-center py-1.5">
                          <MatchCard
                            match={match}
                            athletes={athletes}
                            number={numbers.get(match.id)}
                            hasFeeder={round > 0}
                            onChoose={choose}
                          />
                        </div>
                      ))}
                      {!last && pair.length === 2 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-3 top-1/4 bottom-1/4 w-3 rounded-r-md border-y border-r border-black/25"
                        />
                      )}
                    </div>
                  ))}
                </div>
                {last && resolved.thirdPlace && (
                  <div className="mt-4">
                    <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-[#111111]/55">
                      Disputa de 3º lugar
                    </p>
                    <MatchCard
                      match={resolved.thirdPlace}
                      athletes={athletes}
                      number={numbers.get(THIRD_PLACE_ID)}
                      hasFeeder={false}
                      onChoose={choose}
                    />
                  </div>
                )}
              </div>
            );
          })}
          <Podium
            podium={resolved.podium}
            athletes={athletes}
            thirdPlaceMatch={Boolean(resolved.thirdPlace)}
          />
        </div>
      </div>

      <p className="mt-6 border-t border-black/10 pt-3 text-xs text-[#111111]/50">
        Chave gerada grátis no{" "}
        <strong className="font-semibold text-[#111111]/70">AMT Dojo Manager</strong> ·
        amtdojomanager.com.br
      </p>
    </section>
  );
}

function MatchCard({
  match,
  athletes,
  number,
  hasFeeder,
  onChoose,
}: {
  match: Match;
  athletes: Athlete[];
  number?: number;
  hasFeeder: boolean;
  onChoose: (match: Match, side: Side) => void;
}) {
  const ready = typeof match.a === "number" && typeof match.b === "number";
  return (
    <div
      className={`relative w-full rounded-xl border border-black/15 bg-white shadow-sm ${
        hasFeeder
          ? "before:absolute before:-left-3 before:top-1/2 before:w-3 before:border-t before:border-black/25"
          : ""
      }`}
    >
      {number !== undefined && (
        <span className="absolute -top-2 left-2 rounded-full bg-[#111111] px-1.5 text-[10px] font-bold leading-4 text-white">
          Luta {number}
        </span>
      )}
      <AthleteRow
        athletes={athletes}
        entrant={match.a}
        won={match.winner !== undefined && match.winner === match.a}
        decided={match.winner !== undefined}
        bye={match.bye}
        disabled={!ready}
        onClick={() => onChoose(match, "a")}
      />
      <div className="border-t border-black/10" />
      <AthleteRow
        athletes={athletes}
        entrant={match.b}
        won={match.winner !== undefined && match.winner === match.b}
        decided={match.winner !== undefined}
        bye={match.bye}
        disabled={!ready}
        onClick={() => onChoose(match, "b")}
      />
    </div>
  );
}

function AthleteRow({
  athletes,
  entrant,
  won,
  decided,
  bye,
  disabled,
  onClick,
}: {
  athletes: Athlete[];
  entrant: number | null | undefined;
  won: boolean;
  decided: boolean;
  bye: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  if (entrant === undefined) {
    return <div className="px-3 py-2 text-sm italic text-[#111111]/40">Aguardando</div>;
  }
  if (entrant === null) {
    return <div className="px-3 py-2 text-sm italic text-[#111111]/40">— passa direto</div>;
  }
  const athlete = athletes[entrant];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={won}
      title={disabled ? undefined : won ? "Desfazer" : `${athlete.name} venceu`}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors first:rounded-t-xl last:rounded-b-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C1121F]/40 ${
        won
          ? "bg-emerald-50 font-bold text-emerald-900"
          : decided && !bye
            ? "text-[#111111]/40"
            : "hover:bg-[#C1121F]/5"
      } disabled:cursor-default`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate">{athlete.name}</span>
        {athlete.team && (
          <span className="block truncate text-xs font-normal text-[#111111]/50">
            {athlete.team}
          </span>
        )}
      </span>
      {won && !bye && <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />}
    </button>
  );
}

function Podium({
  podium,
  athletes,
  thirdPlaceMatch,
}: {
  podium: { first?: number; second?: number; thirds: number[] };
  athletes: Athlete[];
  thirdPlaceMatch: boolean;
}) {
  const name = (index?: number) => (index === undefined ? "—" : athletes[index].name);
  const thirds = podium.thirds.length > 0 ? podium.thirds.map((index) => name(index)) : ["—"];
  const places = [
    { label: "Campeão", value: name(podium.first), color: "text-amber-500" },
    { label: "Vice", value: name(podium.second), color: "text-slate-400" },
    {
      label: thirdPlaceMatch ? "3º lugar" : "3º lugar (dois bronzes)",
      value: thirds.join(" · "),
      color: "text-orange-700",
    },
  ];
  return (
    <div className="flex w-56 shrink-0 flex-col">
      <p className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-[#111111]/55">
        Pódio
      </p>
      <div className="flex flex-1 flex-col justify-center gap-3">
        {places.map((place) => (
          <div
            key={place.label}
            className="flex items-start gap-2 rounded-xl border border-black/10 bg-[#FAFAFA] px-3 py-2"
          >
            <Medal className={`mt-0.5 h-5 w-5 shrink-0 ${place.color}`} aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#111111]/50">
                {place.label}
              </p>
              <p className="text-sm font-bold">{place.value}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ToolbarButton({
  onClick,
  disabled,
  icon,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-black/15 bg-white px-4 text-sm font-semibold transition-colors hover:border-[#C1121F]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C1121F]/40 disabled:opacity-40"
    >
      <span aria-hidden="true">{icon}</span>
      {children}
    </button>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        value={value}
        maxLength={80}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-11 rounded-xl border border-black/15 bg-white px-3 text-base outline-none focus:ring-2 focus:ring-[#C1121F]/40"
      />
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: string;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-[#C1121F]"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-[#111111]/55">{hint}</span>
      </span>
    </label>
  );
}
