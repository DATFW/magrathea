/**
 * A reading calendar for one year — 34 books across 12 months.
 *
 * **This is example data.** It is shaped exactly like a real reading plan,
 * because the shape is what the system reads: five consecutive "very high"
 * months from May to October is a fact about the year that the shadow can use —
 * *"this is your fourth straight month at very high load"* informs, where
 * *"you're behind"* only nags.
 *
 * The titles are public-domain works, chosen so the example can ship in a
 * public repository. A real user's reading list is their own data and belongs
 * in their storage, not in version control — see
 * [`docs/atlas/dados-pessoais.md`](../../../../docs/atlas/dados-pessoais.md).
 *
 * **Authors are deliberately absent.** The source format carries titles only,
 * and filling in an author the source never gave is precisely what the
 * intelligence layer's verifier exists to stop a model from doing. The rule
 * does not bend for a human guesser either.
 */

export type ReadingLoad = "moderada" | "alta" | "muito-alta";

export const LOAD_LABELS: Record<ReadingLoad, string> = {
  moderada: "Moderate",
  alta: "High",
  "muito-alta": "Very high",
};

export interface CalendarMonth {
  /** 1 = January. */
  month: number;
  label: string;
  load: ReadingLoad;
  titles: string[];
  /** What the calendar says about this month, when it says anything. */
  note?: string;
}

export const YEAR_2027 = 2027;

export const CALENDAR_2027: CalendarMonth[] = [
  {
    month: 1,
    label: "January",
    load: "moderada",
    titles: ["Meditations", "Walden", "On Liberty"],
  },
  {
    month: 2,
    label: "February",
    load: "moderada",
    titles: ["The Prince", "Utopia", "Essays"],
  },
  {
    month: 3,
    label: "March",
    load: "alta",
    titles: ["Crime and Punishment", "Death in Venice", "The Metamorphosis"],
  },
  {
    month: 4,
    label: "April",
    load: "alta",
    titles: ["Oliver Twist", "Frankenstein", "Jane Eyre"],
  },
  {
    month: 5,
    label: "May",
    load: "muito-alta",
    titles: ["The Betrothed", "The Birth of Tragedy", "Leviathan"],
    note: "The Betrothed is the month's protagonist. The Birth of Tragedy runs alongside it, not as something to finish quickly.",
  },
  {
    month: 6,
    label: "June",
    load: "muito-alta",
    titles: ["Moby-Dick"],
    note: "One book, and it takes the whole month.",
  },
  {
    month: 7,
    label: "July",
    load: "alta",
    titles: [
      "The Narrative of Arthur Gordon Pym",
      "The Lusiads",
      "Two Years Before the Mast",
    ],
    note: "The novel first, the first-hand account afterwards: the historical experience reads differently once the literary one has landed.",
  },
  {
    month: 8,
    label: "August",
    load: "muito-alta",
    titles: [
      "Anna Karenina",
      "The Death of Ivan Ilyich",
      "Democracy in America",
    ],
    note: "Leave plenty of room for Tolstoy. Democracy in America works as the counterweight.",
  },
  {
    month: 9,
    label: "September",
    load: "muito-alta",
    titles: [
      "Les Misérables",
      "Fathers and Sons",
      "The Social Contract",
      "The Communist Manifesto",
    ],
    note: "The most demanding month: four books. The last one may well have to be pushed into October.",
  },
  {
    month: 10,
    label: "October",
    load: "muito-alta",
    titles: [
      "Toilers of the Sea",
      "The Brothers Karamazov",
      "Thus Spoke Zarathustra",
    ],
  },
  {
    month: 11,
    label: "November",
    load: "alta",
    titles: ["Dead Souls", "The Overcoat", "Faust"],
  },
  {
    month: 12,
    label: "December",
    load: "muito-alta",
    titles: ["Ivanhoe", "Don Quixote"],
  },
];

/**
 * The three pacing rules the calendar sets.
 *
 * They live here rather than in a comment because the tower shows them: without
 * them the calendar reads as an obligation to finish 34 books, which is the
 * reading that makes a person give up in March.
 */
export const READING_RULES = [
  {
    id: "principal",
    label: "Main book",
    what: "A novel or essay that gets most of the time.",
  },
  {
    id: "paralelo",
    label: "Parallel book",
    what: "Something short, or in more accessible language.",
  },
  {
    id: "oportunidade",
    label: "Opportunity book",
    what: "Only started once the others are well advanced.",
  },
] as const;

/** 34 — counted from the list, never written by hand. */
export const TOTAL_2027 = CALENDAR_2027.reduce(
  (total, mes) => total + mes.titles.length,
  0
);
