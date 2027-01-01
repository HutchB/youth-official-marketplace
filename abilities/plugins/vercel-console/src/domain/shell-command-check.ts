const USE_TOOL =
	"Use the vercel_operate tool for this, so the user sees what changes and approves it. Do not try another way to run it.";
const USE_TOOL_DEPLOY = `${USE_TOOL} It uploads a folder that is linked to a Vercel project; if this one is not linked yet, run \`vercel link\` first.`;
const NOT_OFFERED =
	"Deleting Vercel projects or deployments is not available to agents. Tell the user what you wanted to delete and let them do it.";

/** Splits a shell line into simple commands of words. Good enough to read a command, not to run it. */
export function splitCommands(line: string): string[][] {
	const commands: string[][] = [];
	let words: string[] = [];
	let word: string | null = null;
	let quote: '"' | "'" | null = null;
	const endWord = (): void => {
		if (word !== null) words.push(word);
		word = null;
	};
	const endCommand = (): void => {
		endWord();
		if (words.length) commands.push(words);
		words = [];
	};
	for (let index = 0; index < line.length; index += 1) {
		const character = line[index]!;
		if (quote === "'") {
			if (character === "'") quote = null;
			else word = (word ?? "") + character;
		} else if (character === "\\") {
			index += 1;
			if (line[index] !== "\n") word = (word ?? "") + (line[index] ?? "");
		} else if (character === "`" || (character === "$" && line[index + 1] === "(")) {
			// A command substitution runs even inside double quotes. Read what is in it separately.
			const close = character === "`" ? line.indexOf("`", index + 1) : closingParenthesis(line, index + 1);
			const end = close < 0 ? line.length : close;
			commands.push(...splitCommands(line.slice(index + (character === "`" ? 1 : 2), end)));
			word ??= "";
			index = end;
		} else if (quote === '"') {
			if (character === '"') quote = null;
			else word = (word ?? "") + character;
		} else if (character === '"' || character === "'") {
			quote = character;
			word ??= "";
		} else if (character === "#" && word === null) {
			const newline = line.indexOf("\n", index);
			index = newline < 0 ? line.length : newline - 1;
		} else if (";|&()\n".includes(character)) endCommand();
		else if (/\s/u.test(character)) endWord();
		else word = (word ?? "") + character;
	}
	endCommand();
	return commands;
}

function closingParenthesis(line: string, open: number): number {
	let depth = 0;
	for (let index = open; index < line.length; index += 1) {
		if (line[index] === "(") depth += 1;
		else if (line[index] === ")") {
			depth -= 1;
			if (depth === 0) return index;
		}
	}
	return -1;
}

const WRAPPERS = new Set(["sudo", "env", "command", "exec", "time", "nohup", "then", "do", "else", "if", "!", "{"]);
const RUNNERS: Record<string, readonly string[]> = {
	npx: [],
	bunx: [],
	pnpx: [],
	npm: ["exec", "x"],
	pnpm: ["dlx", "exec"],
	yarn: ["dlx", "exec"],
	bun: ["x"],
};
const SHELLS = new Set(["bash", "sh", "zsh"]);
const isVercel = (word: string): boolean => /^(?:.*\/)?(?:vercel|vc)(?:@[^/]+)?$/u.test(word);
const baseName = (word: string): string => word.slice(word.lastIndexOf("/") + 1);

/** The arguments given to the Vercel CLI, or null when the command is something else. */
function vercelArguments(words: readonly string[]): readonly string[] | null {
	let index = 0;
	while (index < words.length) {
		const word = words[index]!;
		if (/^[A-Za-z_][A-Za-z0-9_]*=/u.test(word) || WRAPPERS.has(word) || (index > 0 && word.startsWith("-"))) index += 1;
		else break;
	}
	const program = words[index];
	if (program === undefined) return null;
	if (isVercel(program)) return words.slice(index + 1);
	const subcommands = Object.hasOwn(RUNNERS, baseName(program)) ? RUNNERS[baseName(program)]! : null;
	if (!subcommands) return null;
	index += 1;
	if (subcommands.length) {
		if (!subcommands.includes(words[index] ?? "")) return null;
		index += 1;
	}
	while (words[index]?.startsWith("-")) index += 1;
	return words[index] !== undefined && isVercel(words[index]!) ? words.slice(index + 1) : null;
}

const VALUE_OPTIONS = new Set([
	"--cwd",
	"--scope",
	"-S",
	"--token",
	"-t",
	"--local-config",
	"-A",
	"--global-config",
	"-Q",
	"--team",
	"-T",
	"--project",
	"--target",
	"--env",
	"-e",
	"--build-env",
	"-b",
	"--meta",
	"-m",
	"--regions",
	"--format",
	"-F",
	"--archive",
]);
const DEPLOY_ONLY = new Set(["--prod", "--prebuilt", "--temporary"]);
/** Everything else the CLI knows. A word that is not a command is a folder to deploy. */
const OTHER_COMMANDS = new Set(
	"activity agent agent-runs ai-gateway alerts alias aliases api bisect blob build buy cache cert certs connect contract cron crons curl deploy-hooks dev develop dns docs domain domains doctor edge-config env firewall flags git global-config guidance help httpstat init inspect install i integration integration-resource ir link list ls login logout log logs mcp metrics microfrontends mf oauth-apps open project projects pull redirects rolling-release rr routes sandbox signup skills switch target targets team teams telemetry tokens traces upgrade usage vcr webhooks whoami".split(
		" ",
	),
);

function checkVercel(args: readonly string[]): string | null {
	if (args.some((argument) => argument === "--help" || argument === "-h")) return null;
	const words: string[] = [];
	for (let index = 0; index < args.length; index += 1) {
		if (VALUE_OPTIONS.has(args[index]!)) index += 1;
		else if (!args[index]!.startsWith("-")) words.push(args[index]!);
	}
	const [command, second] = words;
	if (command === undefined) {
		const asksVersion = args.some((argument) => argument === "--version" || argument === "-v");
		return asksVersion ? null : USE_TOOL_DEPLOY;
	}
	switch (command) {
		case "deploy":
			// `deploy wait` follows a deployment, and `--dry` uploads nothing.
			return second === "wait" || args.includes("--dry") ? null : USE_TOOL_DEPLOY;
		case "redeploy":
			return USE_TOOL;
		case "promote":
		case "rollback":
			return second === undefined || second === "status" ? null : USE_TOOL;
		case "remove":
		case "rm":
			return NOT_OFFERED;
		case "project":
		case "projects":
			return second === "rm" || second === "remove" ? NOT_OFFERED : null;
		case "api":
			return checkApi(args);
		default:
			if (args.some((argument) => DEPLOY_ONLY.has(argument))) return command === "build" ? null : USE_TOOL_DEPLOY;
			return OTHER_COMMANDS.has(command) ? null : USE_TOOL_DEPLOY;
	}
}

function checkApi(args: readonly string[]): string | null {
	const path = args.find((argument) => argument.startsWith("/") || argument.startsWith("https://")) ?? "";
	const methodAt = args.findIndex((argument) => argument === "-X" || argument === "--method");
	const joined = args.find((argument) => /^(?:--method=|-X.)/u.test(argument))?.replace(/^(?:--method=|-X)/u, "");
	const hasBody = args.some((argument) => /^(?:-F|-f|--field|--raw-field|--input)(?:=|$)/u.test(argument));
	const method = ((methodAt >= 0 ? args[methodAt + 1] : joined) ?? (hasBody ? "POST" : "GET")).toUpperCase();
	if (method === "GET") return null;
	if (method === "DELETE") return /\/(?:projects|deployments)\/[^/?]+(?:\?|$)/u.test(path) ? NOT_OFFERED : null;
	return /\/v\d+\/(?:now\/)?deployments(?:\?|$)|\/(?:promote|rollback)\//u.test(path) ? USE_TOOL : null;
}

/**
 * Why an agent may not run this shell line, or null. Catches the ordinary ways to deploy, go live, roll
 * back or delete with the CLI. It is a guard against mistakes, not a security boundary: scripts, aliases
 * and other tools can still reach Vercel.
 */
export function checkShellCommand(line: string, depth = 0): string | null {
	for (const words of splitCommands(line)) {
		const args = vercelArguments(words);
		if (args) {
			const problem = checkVercel(args);
			if (problem) return problem;
			continue;
		}
		const shell = words.findIndex((word) => SHELLS.has(baseName(word)));
		const script = shell >= 0 ? words.findIndex((word, index) => index > shell && /^-[a-z]*c$/u.test(word)) : -1;
		if (script >= 0 && depth < 3) {
			const problem = checkShellCommand(words[script + 1] ?? "", depth + 1);
			if (problem) return problem;
		}
	}
	return null;
}
