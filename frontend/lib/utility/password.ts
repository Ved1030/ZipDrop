const classes = {
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
  numbers: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
};
type CharacterClass = keyof typeof classes;
export type PasswordOptions = {
  length: number;
  count: number;
  enabled: Record<CharacterClass, boolean>;
  excludeAmbiguous: boolean;
};

export const defaultPasswordOptions: PasswordOptions = {
  length: 16, count: 1,
  enabled: {uppercase: true, lowercase: true, numbers: true, symbols: true},
  excludeAmbiguous: true,
};

function randomIndex(bound: number) {
  const threshold = 2 ** 32 - (2 ** 32 % bound);
  const value = new Uint32Array(1);
  do { crypto.getRandomValues(value); } while (value[0] >= threshold);
  return value[0] % bound;
}

function range(value: number, min: number, max: number) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Choose a number from ${min} to ${max}.`);
}

export function generatePasswords({length, count, enabled, excludeAmbiguous}: PasswordOptions) {
  range(length, 8, 128);
  range(count, 1, 10);
  const groups = (Object.keys(classes) as CharacterClass[]).filter(key => enabled[key])
    .map(key => excludeAmbiguous ? classes[key].replace(/[0Ol1I|]/g, "") : classes[key]);
  if (!groups.length) throw new Error("Enable at least one character type.");
  const alphabet = groups.join("");
  let combinations = 0;
  // Inclusion–exclusion counts only strings containing every enabled class.
  for (let subset = 0; subset < 2 ** groups.length; subset++) {
    let removed = 0;
    let sign = 1;
    groups.forEach((group, index) => {
      if (subset & (1 << index)) { removed += group.length; sign = -sign; }
    });
    combinations += sign * (alphabet.length - removed) ** length;
  }
  const values = Array.from({length: count}, () => {
    // Reject the whole draw to remain uniform across all compliant passwords.
    for (let attempt = 0; attempt < 256; attempt++) {
      const value = Array.from({length}, () => alphabet[randomIndex(alphabet.length)]).join("");
      if (groups.every(group => [...value].some(char => group.includes(char)))) return value;
    }
    throw new Error("Could not generate a password. Try Generate again.");
  });
  return {values, bits: Math.log2(combinations)};
}

export function generatePassphrases(list: readonly string[], words: number, count: number, separator: string, capitalize: boolean) {
  range(words, 3, 12);
  range(count, 1, 10);
  if (list.length !== 7776) throw new Error("The passphrase word list is unavailable.");
  if (!["-", " ", ".", "_"].includes(separator)) throw new Error("Choose a supported word separator.");
  const eligible = separator === "-" ? list.filter(word => !word.includes("-")) : list;
  const values = Array.from({length: count}, () => Array.from({length: words}, () => {
    const word = eligible[randomIndex(eligible.length)];
    return capitalize ? word[0].toUpperCase() + word.slice(1) : word;
  }).join(separator));
  return {values, bits: words * Math.log2(eligible.length)};
}
