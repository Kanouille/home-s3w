import type { Command } from './command';
import { importCommands } from './import-commands';
import { objectCommands } from './object-commands';
import { placeCommands } from './place-commands';
import { placementCommands } from './placement-commands';
import type { JsonSchema } from './schema';
import { termCommands } from './term-commands';

export const commands = {
  ...placementCommands,
  ...objectCommands,
  ...placeCommands,
  ...termCommands,
  ...importCommands,
};

export type Commands = typeof commands;
export type CommandName = keyof Commands;
export type ParamsOf<N extends CommandName> = Commands[N] extends Command<infer P, unknown> ? P : never;
export type ValueOf<N extends CommandName> =
  Commands[N] extends Command<never, infer V> ? V : ReturnType<Commands[N]['run']>;

/** Les commandes telles qu'on les présente à un agent. */
export const describeCommands = (): { name: CommandName; description: string; parameters: JsonSchema }[] =>
  (Object.keys(commands) as CommandName[]).map((name) => ({
    name,
    description: commands[name].summary,
    parameters: commands[name].params.json,
  }));
