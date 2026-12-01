export function parseArgs(argv, config = {}) {
  const valueOptions = new Set(config.valueOptions ?? []);
  const booleanOptions = new Set(config.booleanOptions ?? []);
  const aliasMap = config.aliasMap ?? {};
  const unknownMode = config.unknownMode ?? "positional";
  const options = {};
  const positionals = [];
  const unknown = [];
  let passthrough = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (passthrough) {
      positionals.push(token);
      continue;
    }

    if (token === "--") {
      passthrough = true;
      continue;
    }

    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
      continue;
    }

    if (token.startsWith("--")) {
      const [rawKey, inlineValue] = token.slice(2).split("=", 2);
      const key = aliasMap[rawKey] ?? rawKey;

      if (booleanOptions.has(key)) {
        options[key] = inlineValue === undefined ? true : inlineValue !== "false";
        continue;
      }

      if (valueOptions.has(key)) {
        const nextValue = inlineValue ?? argv[index + 1];
        if (nextValue === undefined) {
          throw new Error(`Missing value for --${rawKey}`);
        }
        options[key] = nextValue;
        if (inlineValue === undefined) {
          index += 1;
        }
        continue;
      }

      if (unknownMode === "error") {
        throw new Error(`Unknown option --${rawKey}`);
      }
      if (unknownMode === "warn") {
        unknown.push(token);
        continue;
      }
      positionals.push(token);
      continue;
    }

    const shortKey = token.slice(1);
    const key = aliasMap[shortKey] ?? shortKey;

    if (booleanOptions.has(key)) {
      options[key] = true;
      continue;
    }

    if (valueOptions.has(key)) {
      const nextValue = argv[index + 1];
      if (nextValue === undefined) {
        throw new Error(`Missing value for -${shortKey}`);
      }
      options[key] = nextValue;
      index += 1;
      continue;
    }

    if (unknownMode === "error") {
      throw new Error(`Unknown option -${shortKey}`);
    }
    if (unknownMode === "warn") {
      unknown.push(token);
      continue;
    }
    positionals.push(token);
  }

  return { options, positionals, unknown };
}

// Outside quotes a backslash escapes a quote (it\'s, \"hi\"). Inside a quoted
// value it escapes the closing quote only within a word; before whitespace or
// the end of input it ends the value instead, as in "C:\My Pictures\", so it is
// kept and the quote still closes. A backslash before anything else (C:\repo\,
// \\server\share, \d+) is always kept.
function isEscapable(characters, index, quote) {
  const next = characters[index + 1];
  if (next !== "'" && next !== "\"") {
    return false;
  }
  if (!quote || next !== quote) {
    return true;
  }
  const after = characters[index + 2];
  return after !== undefined && !/\s/.test(after);
}

/**
 * Split a slash command's $ARGUMENTS string. A backslash is kept everywhere
 * except where it escapes a quote (see isEscapable), so Windows paths (C:\Users\...,
 * \\server\share, C:\repo\) and prompt text like \d+ arrive intact.
 */
export function splitRawArgumentString(raw) {
  const characters = Array.from(raw);
  const tokens = [];
  let current = "";
  let quote = null;

  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index];

    if (character === "\\" && isEscapable(characters, index, quote)) {
      current += characters[index + 1];
      index += 1;
      continue;
    }

    if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        current += character;
      }
      continue;
    }

    if (character === "'" || character === "\"") {
      quote = character;
      continue;
    }

    if (/\s/.test(character)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += character;
  }

  if (current) {
    tokens.push(current);
  }

  return tokens;
}
