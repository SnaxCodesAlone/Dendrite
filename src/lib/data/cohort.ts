/**
 * The seeded demo cohort — 28 Grade-7 students, synthetic but research-grounded.
 *
 * Every wrong answer is a REAL documented misconception signature, written
 * the way kids actually write. The pipeline that processes these is the same
 * one that processes a live judge joining from their phone.
 *
 * Buckets per item are defined in answer pools; each student is a profile of
 * (item -> bucket, variant) picks, resolved deterministically at load.
 */

interface AnswerPool {
  [itemId: string]: Record<string, string[]>;
}

/** bucket "correct" | misconception id | "blank" */
export const POOLS: AnswerPool = {
  q1: {
    correct: [
      "11/12. i made the bottoms the same first, 2/3 = 8/12 and 1/4 = 3/12, then 8+3 = 11",
      "11/12 because 12 works for both, 8/12 + 3/12",
      "11/12. LCM of 3 and 4 is 12 so 8/12 + 3/12 = 11/12",
    ],
    "M-MEDIANT": [
      "3/7 because you just add the tops and the bottoms",
      "3/7. 2+1 = 3 and 3+4 = 7",
      "i got 3/7, add the top numbers then the bottom numbers",
    ],
    "M-TOPS": [
      "3/3 because 2+1 = 3 and the bottom stays the same",
      "3/4. add the tops, keep the bottom",
    ],
    "M-OPCONF": [
      "i made them 8/12 and 3/12 then added and got 11/24, you add the tops and the bottoms after you times",
      "11/24? 8/12 + 3/12, add tops and bottoms",
    ],
    blank: ["idk we never learned this", ""],
  },
  q2: {
    correct: [
      "3/7 is bigger. same amount of pieces but sevenths are bigger than elevenths",
      "3/7 because with the same top the smaller bottom wins",
      "3/7. 3/11 is less because cutting into 11 makes tiny pieces",
    ],
    "M-WNB": [
      "3/11 is bigger because 11 is bigger than 7",
      "3/11 since 11 > 7 so its more",
      "3/11, the bottom number is bigger so the fraction is bigger",
    ],
    blank: ["cant tell without making them the same i think", "no idea sorry"],
  },
  q3: {
    correct: [
      "1/6. you times the tops and times the bottoms, 1x1=1 and 2x3=6",
      "1/6 because a third of a half is a sixth",
      "1/6, multiply straight across",
    ],
    "M-OPCONF": [
      "5/6. i did 1/2 + 1/3 = 5/6",
      "5/6? added them, 3+2 over 6",
    ],
    "M-MEDIANT": ["2/5. 1+1 = 2 and 2+3 = 5", "2/5, add the tops add the bottoms"],
    "M-XMULT": [
      "3/2. cross multiply, 1x3 on top and 2x1 on the bottom",
      "3/2, butterfly method",
    ],
    blank: ["?? it doesnt work with different bottoms", ""],
  },
  q4: {
    correct: [
      "6 because 6 halves fit into 3",
      "6. keep change flip, 3 x 2/1 = 6",
      "6. dividing by a half is like timesing by 2",
    ],
    "M-FLIP": [
      "1/6. i flipped the first one, 1/3 x 1/2",
      "1/6, flip 3 into 1/3 then multiply",
      "1/6, you flip the first number and times",
    ],
    "M-OPCONF": [
      "2 1/2. 3 minus a half is 2 and a half",
      "2 1/2, took the half away from 3",
    ],
    "M-WNB": ["3/2. 3 x 1/2 = 3/2", "3/2, times the tops and bottoms"],
    blank: ["we skipped this section tbh", ""],
  },
  q5: {
    correct: [
      "2/3. divide top and bottom by 2",
      "2/3, divide both by their common factor 2",
      "2/3 because half of 4 is 2 and half of 6 is 3",
    ],
    "M-REDSUB": [
      "2/4. take 2 off the top and 2 off the bottom",
      "2/4, i subtracted 2 from each number",
      "2/6, took 2 off the top only",
    ],
    blank: ["4/6 is already small enough?", ""],
  },
  q6: {
    correct: [
      "9/10. 4/10 + 5/10 = 9/10",
      "9/10, 2/5 = 4/10 and 1/2 = 5/10",
      "0.9",
    ],
    "M-MEDIANT": [
      "3/7. add tops and bottoms",
      "3/7, 2+1 and 5+2",
    ],
    "M-TOPS": ["3/5, 2+1 = 3 keep the 5", "3/2, add tops keep the second bottom"],
    "M-OPCONF": [
      "9/20. i did 4/10 + 5/10 and added tops and bottoms",
      "9/20, after making them tenths add the tops and bottoms",
    ],
    blank: ["forgot how to do different bottoms", ""],
  },
  q7: {
    correct: [
      "2/5. two one-fifths is two fifths",
      "2/5, i timesed just the top by 2",
      "2/5 because 2 x 1/5 means two of them",
    ],
    "M-WNB": [
      "2/10. times the top and the bottom by 2",
      "2/10 because 2x1 = 2 and 2x5 = 10",
      "2/10, you have to times both numbers",
    ],
    "M-OPCONF": ["3/5. 2 + 1 = 3", "3/5, add them"],
    blank: ["", "no clue"],
  },
  q8: {
    correct: [
      "3/4. its 9/12 and 2/3 is only 8/12",
      "3/4 because 0.75 > 0.66",
      "3/4, make them 9/12 and 8/12",
    ],
    "M-GAP": [
      "they are equal, both are one away from the whole",
      "same. 3/4 is one away and 2/3 is one away so they tie",
      "equal because both missing one piece",
    ],
    "M-UNIT": [
      "2/3 is bigger because thirds are bigger than fourths",
      "2/3, the pieces are bigger",
    ],
    "M-WNB": ["2/3, because 2 and 3 are lower numbers", "2/3 since 4 is bigger it makes it smaller? no wait, 2/3"],
    blank: ["cant compare those", ""],
  },
};

export interface SeedStudent {
  id: string;
  name: string;
  /** answers: itemId -> [bucket, variantIndex] */
  answers: Record<string, [string, number]>;
}

const S = (
  id: string,
  name: string,
  answers: Record<string, [string, number]>
): SeedStudent => ({ id, name, answers });

/**
 * 28 students:
 *  - s01-s07  strong (mostly correct)
 *  - s08-s16  mixed
 *  - s17-s22  the whole-number-bias cluster (the big storm)
 *  - s23-s28  struggling (varied signatures + blanks)
 */
export const COHORT: SeedStudent[] = [
  // --- strong ---
  S("s01", "Amara Okafor", {
    q1: ["correct", 0], q2: ["correct", 0], q3: ["correct", 0],
    q4: ["correct", 0], q5: ["correct", 0], q6: ["correct", 0],
    q7: ["correct", 0], q8: ["correct", 0],
  }),
  S("s02", "Diego Ramirez", {
    q1: ["correct", 1], q2: ["correct", 1], q3: ["correct", 1],
    q4: ["correct", 1], q5: ["correct", 1], q6: ["correct", 1],
    q7: ["correct", 1], q8: ["correct", 1],
  }),
  S("s03", "Priya Nair", {
    q1: ["correct", 2], q2: ["correct", 2], q3: ["correct", 2],
    q4: ["M-FLIP", 0], q5: ["correct", 0], q6: ["correct", 2],
    q7: ["correct", 2], q8: ["correct", 2],
  }),
  S("s04", "Noah Kim", {
    q1: ["correct", 0], q2: ["correct", 0], q4: ["correct", 2],
    q5: ["correct", 1], q6: ["correct", 0], q7: ["correct", 0],
    q8: ["correct", 0],
  }),
  S("s05", "Zainab Hassan", {
    q1: ["correct", 1], q2: ["correct", 1], q3: ["correct", 0],
    q4: ["correct", 0], q5: ["correct", 2], q6: ["correct", 1],
    q7: ["correct", 1], q8: ["correct", 1],
  }),
  S("s06", "Liam Chen", {
    q1: ["correct", 2], q2: ["correct", 2], q3: ["correct", 1],
    q5: ["correct", 0], q6: ["correct", 2], q7: ["correct", 2],
    q8: ["correct", 2],
  }),
  S("s07", "Maya Thompson", {
    q1: ["correct", 0], q2: ["correct", 0], q3: ["correct", 2],
    q4: ["correct", 1], q5: ["correct", 1], q6: ["correct", 0],
    q7: ["correct", 0], q8: ["correct", 0],
  }),
  // --- mixed ---
  S("s08", "Ethan Park", {
    q1: ["M-MEDIANT", 0], q2: ["correct", 0], q3: ["correct", 0],
    q4: ["correct", 1], q5: ["correct", 0], q6: ["M-MEDIANT", 0],
    q7: ["correct", 0], q8: ["correct", 0],
  }),
  S("s09", "Sofia Rossi", {
    q1: ["correct", 1], q2: ["correct", 1], q3: ["M-OPCONF", 0],
    q4: ["correct", 0], q5: ["M-REDSUB", 0], q6: ["correct", 1],
    q7: ["correct", 1],
  }),
  S("s10", "Andre Johnson", {
    q1: ["M-MEDIANT", 1], q2: ["M-WNB", 0], q3: ["M-MEDIANT", 0],
    q4: ["correct", 2], q5: ["correct", 1], q6: ["M-MEDIANT", 1],
    q7: ["M-WNB", 0], q8: ["correct", 1],
  }),
  S("s11", "Yuki Tanaka", {
    q1: ["correct", 2], q2: ["correct", 2], q3: ["correct", 2],
    q4: ["M-FLIP", 1], q5: ["correct", 2], q6: ["correct", 2],
    q8: ["M-GAP", 0],
  }),
  S("s12", "Omar Haddad", {
    q1: ["M-TOPS", 0], q2: ["correct", 0], q3: ["correct", 0],
    q5: ["correct", 0], q6: ["M-TOPS", 0], q7: ["correct", 0],
    q8: ["correct", 2],
  }),
  S("s13", "Grace Liu", {
    q1: ["correct", 0], q2: ["correct", 1], q3: ["correct", 1],
    q4: ["correct", 0], q5: ["correct", 1], q6: ["correct", 1],
    q7: ["M-WNB", 1], q8: ["M-UNIT", 0],
  }),
  S("s14", "Kwame Mensah", {
    q1: ["M-OPCONF", 0], q2: ["correct", 2], q3: ["M-OPCONF", 1],
    q4: ["M-OPCONF", 0], q5: ["correct", 2], q6: ["M-OPCONF", 0],
    q7: ["M-OPCONF", 1],
  }),
  S("s15", "Isabella Cruz", {
    q1: ["correct", 1], q2: ["correct", 0], q3: ["M-XMULT", 0],
    q4: ["correct", 1], q5: ["correct", 0], q6: ["correct", 2],
    q7: ["correct", 1], q8: ["correct", 1],
  }),
  S("s16", "Rohan Gupta", {
    q1: ["correct", 2], q2: ["M-WNB", 1], q3: ["correct", 0],
    q4: ["M-WNB", 0], q5: ["correct", 1], q6: ["correct", 0],
    q7: ["M-WNB", 2], q8: ["correct", 0],
  }),
  // --- the whole-number-bias cluster (big storm) ---
  S("s17", "Marcus Reed", {
    q1: ["M-MEDIANT", 0], q2: ["M-WNB", 0], q3: ["M-MEDIANT", 1],
    q5: ["M-REDSUB", 1], q6: ["M-MEDIANT", 0], q7: ["M-WNB", 0],
    q8: ["M-WNB", 0],
  }),
  S("s18", "Leah Fischer", {
    q1: ["M-MEDIANT", 2], q2: ["M-WNB", 1], q3: ["M-MEDIANT", 0],
    q6: ["M-MEDIANT", 1], q7: ["M-WNB", 1], q8: ["M-UNIT", 1],
  }),
  S("s19", "Jamal Wright", {
    q1: ["M-MEDIANT", 1], q2: ["M-WNB", 2], q3: ["M-MEDIANT", 1],
    q5: ["M-REDSUB", 0], q6: ["M-MEDIANT", 0], q7: ["M-WNB", 2],
  }),
  S("s20", "Chloe Nguyen", {
    q1: ["M-MEDIANT", 0], q2: ["M-WNB", 0], q3: ["M-MEDIANT", 0],
    q6: ["M-MEDIANT", 1], q7: ["M-WNB", 0], q8: ["M-UNIT", 0],
  }),
  S("s21", "Tomas Nowak", {
    q1: ["M-TOPS", 0], q2: ["M-WNB", 1], q3: ["M-MEDIANT", 1],
    q6: ["M-TOPS", 1], q7: ["M-WNB", 1],
  }),
  S("s22", "Aisha Diallo", {
    q1: ["M-MEDIANT", 1], q2: ["M-WNB", 2], q3: ["M-MEDIANT", 0],
    q5: ["M-REDSUB", 2], q6: ["M-MEDIANT", 1], q7: ["M-WNB", 2],
    q8: ["M-WNB", 1],
  }),
  // --- struggling ---
  S("s23", "Ben Foster", {
    q1: ["blank", 0], q2: ["blank", 0], q3: ["blank", 0],
    q4: ["M-FLIP", 0], q5: ["M-REDSUB", 0], q6: ["blank", 0],
    q7: ["blank", 1], q8: ["M-GAP", 1],
  }),
  S("s24", "Nina Petrova", {
    q1: ["M-MEDIANT", 0], q2: ["M-WNB", 0], q3: ["M-XMULT", 0],
    q4: ["M-FLIP", 1], q5: ["M-REDSUB", 1], q6: ["M-MEDIANT", 0],
    q7: ["M-WNB", 0], q8: ["M-GAP", 2],
  }),
  S("s25", "Carlos Silva", {
    q1: ["blank", 1], q2: ["M-WNB", 1], q3: ["blank", 1],
    q4: ["M-FLIP", 2], q5: ["M-REDSUB", 0], q6: ["blank", 1],
    q7: ["blank", 1], q8: ["blank", 0],
  }),
  S("s26", "Hannah Baker", {
    q1: ["M-OPCONF", 0], q2: ["blank", 0], q3: ["M-OPCONF", 0],
    q4: ["M-OPCONF", 1], q5: ["blank", 1], q6: ["M-OPCONF", 0],
    q8: ["M-GAP", 0],
  }),
  S("s27", "Jonas Weber", {
    q1: ["M-TOPS", 0], q2: ["M-WNB", 2], q3: ["M-XMULT", 1],
    q4: ["M-WNB", 1], q5: ["M-REDSUB", 1], q6: ["M-TOPS", 0],
    q7: ["M-WNB", 0], q8: ["M-UNIT", 0],
  }),
  S("s28", "Fatima Zahra", {
    q1: ["M-MEDIANT", 1], q2: ["correct", 0], q3: ["M-MEDIANT", 1],
    q4: ["M-FLIP", 0], q5: ["M-REDSUB", 2], q6: ["M-MEDIANT", 1],
    q7: ["correct", 0], q8: ["M-GAP", 1],
  }),
];

/** Resolve a seed student into raw answer strings. */
export function resolveSeed(student: SeedStudent): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [itemId, [bucket, variant]] of Object.entries(student.answers)) {
    const pool = POOLS[itemId]?.[bucket];
    if (!pool || !pool.length) continue;
    out[itemId] = pool[variant % pool.length] || pool[0];
  }
  return out;
}
