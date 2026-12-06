/**
 * Funções puras do Gerador de Chaves (ferramenta pública): eliminatória simples com byes, sorteio e separação por
 * equipe na 1ª rodada. Sem efeitos colaterais, sem persistência. O sorteio recebe a função aleatória por parâmetro.
 */

export type Athlete = { name: string; team: string };

export const BRACKET_LIMITS = {
  minAthletes: 2,
  maxAthletes: 64,
  nameMax: 60,
  teamMax: 40,
} as const;

/**
 * Lê a lista digitada: um atleta por linha; a equipe vem depois de " - ", " – ", ";" ou tab ("Ana Souza - Equipe X").
 * Linhas vazias são ignoradas; nomes e equipes são cortados no tamanho máximo.
 */
export function parseAthletes(text: string): Athlete[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, ...rest] = line.split(/\s+[-–]\s+|\s*;\s*|\t+/);
      return {
        name: name.trim().slice(0, BRACKET_LIMITS.nameMax),
        team: rest.join(" ").trim().slice(0, BRACKET_LIMITS.teamMax),
      };
    })
    .filter((athlete) => athlete.name.length > 0)
    .slice(0, BRACKET_LIMITS.maxAthletes);
}

/** Menor potência de 2 que cabe todos (mínimo 2). */
export function bracketSizeFor(count: number): number {
  let size = 2;
  while (size < count) size *= 2;
  return size;
}

/**
 * Ordem padrão de cabeças de chave nas posições da 1ª rodada (para 8: 1,8,4,5,2,7,3,6).
 * Os primeiros cabeças ficam o mais longe possível entre si e cada bye cai contra um cabeça diferente.
 */
export function seedPositions(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const total = order.length * 2 + 1;
    order = order.flatMap((seed) => [seed, total - seed]);
  }
  return order;
}

export function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const teamKey = (team: string) => team.trim().toLocaleLowerCase("pt-BR");

/** Intercala as equipes (maior primeiro): A1, B1, C1, A2, B2… para que colegas recebam cabeças distantes. */
function interleaveByTeam(indices: number[], athletes: Athlete[]): number[] {
  const groups = new Map<string, number[]>();
  for (const index of indices) {
    const key = teamKey(athletes[index].team) || `\u0000${index}`;
    groups.set(key, [...(groups.get(key) ?? []), index]);
  }
  const ordered = [...groups.values()].sort((a, b) => b.length - a.length);
  const result: number[] = [];
  for (let round = 0; result.length < indices.length; round += 1) {
    for (const group of ordered) if (round < group.length) result.push(group[round]);
  }
  return result;
}

export type Bracket = {
  /** Tamanho da chave (potência de 2). */
  size: number;
  /** Posições da 1ª rodada, de cima para baixo: índice do atleta em `athletes` ou null (bye). */
  slots: Array<number | null>;
};

export type BuildOptions = {
  /** Sortear a ordem; sem sorteio, a ordem digitada vira a ordem dos cabeças de chave. */
  shuffle: boolean;
  /** Evitar colegas de equipe na mesma luta da 1ª rodada (quando possível). */
  separateTeams: boolean;
  random: () => number;
};

const sameTeam = (athletes: Athlete[], a: number | null, b: number | null) =>
  a !== null &&
  b !== null &&
  teamKey(athletes[a].team) !== "" &&
  teamKey(athletes[a].team) === teamKey(athletes[b].team);

/** Quantas lutas da 1ª rodada juntam atletas da mesma equipe. */
export function firstRoundTeamClashes(bracket: Bracket, athletes: Athlete[]): number {
  let clashes = 0;
  for (let i = 0; i < bracket.slots.length; i += 2)
    if (sameTeam(athletes, bracket.slots[i], bracket.slots[i + 1])) clashes += 1;
  return clashes;
}

export function buildBracket(athletes: Athlete[], options: BuildOptions): Bracket {
  const size = bracketSizeFor(athletes.length);
  let order = athletes.map((_, index) => index);
  if (options.shuffle) order = shuffle(order, options.random);
  if (options.separateTeams) order = interleaveByTeam(order, athletes);

  const slots: Array<number | null> = seedPositions(size).map((seed) =>
    seed <= order.length ? order[seed - 1] : null,
  );

  // Ajuste fino: troca um dos colegas com alguém de outra luta quando a troca não cria outro confronto entre colegas.
  if (options.separateTeams) {
    for (let i = 0; i < size; i += 2) {
      if (!sameTeam(athletes, slots[i], slots[i + 1])) continue;
      for (let j = 0; j < size; j += 1) {
        if (j === i || j === i + 1 || slots[j] === null) continue;
        const partner = j % 2 === 0 ? j + 1 : j - 1;
        const candidate = [...slots];
        [candidate[i + 1], candidate[j]] = [candidate[j], candidate[i + 1]];
        if (
          !sameTeam(athletes, candidate[i], candidate[i + 1]) &&
          !sameTeam(athletes, candidate[j], candidate[partner])
        ) {
          slots.splice(0, size, ...candidate);
          break;
        }
      }
    }
  }
  return { size, slots };
}

export type Side = "a" | "b";
/** Vencedor escolhido em cada luta, pela chave `r-i` (rodada r a partir de 0, luta i de cima para baixo). */
export type Winners = Record<string, Side>;

export type Match = {
  id: string;
  round: number;
  index: number;
  /** Atleta de cada lado: índice, null (bye) ou undefined (ainda aguardando a luta anterior). */
  a: number | null | undefined;
  b: number | null | undefined;
  /** Vencedor: índice, ou undefined enquanto não decidido. */
  winner: number | undefined;
  /** Luta com bye: o atleta passa direto, sem clique. */
  bye: boolean;
};

export type ResolvedBracket = {
  rounds: Match[][];
  /** Disputa de 3º lugar (só com a opção ligada e chave de 4 ou mais). */
  thirdPlace: Match | null;
  podium: { first?: number; second?: number; thirds: number[] };
};

export const matchId = (round: number, index: number) => `r${round}-${index}`;
export const THIRD_PLACE_ID = "3rd";

function resolveMatch(
  id: string,
  round: number,
  index: number,
  a: Match["a"],
  b: Match["b"],
  winners: Winners,
): Match {
  const bye = (a === null) !== (b === null) && a !== undefined && b !== undefined;
  let winner: number | undefined;
  if (bye) winner = (a ?? b) as number;
  else if (a !== undefined && b !== undefined && a !== null && b !== null && winners[id])
    winner = winners[id] === "a" ? a : b;
  return { id, round, index, a, b, winner, bye };
}

const loserOf = (match: Match): number | undefined => {
  if (match.winner === undefined || match.bye) return undefined;
  return match.winner === match.a ? (match.b ?? undefined) : (match.a ?? undefined);
};

/** Monta todas as rodadas a partir da 1ª rodada e dos vencedores escolhidos. */
export function resolveBracket(
  bracket: Bracket,
  winners: Winners,
  thirdPlaceMatch: boolean,
): ResolvedBracket {
  const rounds: Match[][] = [];
  let entrants: Array<number | null | undefined> = bracket.slots;
  for (let round = 0; entrants.length >= 2; round += 1) {
    const matches: Match[] = [];
    for (let index = 0; index < entrants.length / 2; index += 1) {
      matches.push(
        resolveMatch(
          matchId(round, index),
          round,
          index,
          entrants[index * 2],
          entrants[index * 2 + 1],
          winners,
        ),
      );
    }
    rounds.push(matches);
    entrants = matches.map((match) => match.winner);
  }

  const final = rounds[rounds.length - 1][0];
  const semis = rounds.length >= 2 ? rounds[rounds.length - 2] : [];
  const semiLosers = semis.map((match) =>
    match.bye ? null : match.winner === undefined ? undefined : (loserOf(match) ?? null),
  );

  let thirdPlace: Match | null = null;
  const thirds: number[] = [];
  if (thirdPlaceMatch && semis.length === 2) {
    const [a, b] = semiLosers;
    thirdPlace = resolveMatch(THIRD_PLACE_ID, rounds.length - 1, 1, a, b, winners);
    if (thirdPlace.winner !== undefined) thirds.push(thirdPlace.winner);
  } else {
    for (const loser of semiLosers) if (typeof loser === "number") thirds.push(loser);
  }

  return {
    rounds,
    thirdPlace,
    podium: {
      first: final.winner,
      second: final.winner === undefined ? undefined : loserOf(final),
      thirds,
    },
  };
}

/**
 * Marca o vencedor de uma luta. Se o resultado mudou, apaga os resultados das lutas seguintes no caminho até a
 * final (e a disputa de 3º), que dependiam dele. Clicar de novo no mesmo vencedor desfaz a escolha.
 */
export function chooseWinner(
  winners: Winners,
  id: string,
  side: Side,
  totalRounds: number,
): Winners {
  const next: Winners = { ...winners };
  if (next[id] === side) delete next[id];
  else next[id] = side;

  if (id !== THIRD_PLACE_ID) {
    const [round, index] = id.slice(1).split("-").map(Number);
    let position = index;
    for (let r = round + 1; r < totalRounds; r += 1) {
      position = Math.floor(position / 2);
      delete next[matchId(r, position)];
    }
    if (round <= totalRounds - 2) delete next[THIRD_PLACE_ID];
  }
  return next;
}

/** Nome da rodada contado a partir da final. */
export function roundName(round: number, totalRounds: number): string {
  const fromEnd = totalRounds - 1 - round;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return "Semifinal";
  if (fromEnd === 2) return "Quartas de final";
  if (fromEnd === 3) return "Oitavas de final";
  return `${round + 1}ª rodada`;
}
