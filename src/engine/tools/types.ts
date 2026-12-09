/* The tool registry's shared types. Framework-free: the same tools run behind REST, MCP and (later) the in-app agent. */
import type { Slide, Style, Theme } from "../types.js";
import type { ImageKind } from "../slides/images.js";
import type { Check } from "../agent/checks.js";
import type { JevFn } from "../agent/llm.js";
import type { DeckComment } from "../comments.js";
import type { SlideBlob, Version } from "../versions.js";
import type { Alts } from "../alternatives.js";
import type { Doc } from "../docs/types.js";
import type { Block } from "../docs/types.js";
import type { DocComment, CommentOp } from "../comments.js";
import type { DocTree } from "../docs/versions.js";
import type { UserLook } from "../look.js";
import type { Issue, IssueComment, IssueDetail, IssueEvent, MemberLite, Roadmap, Role } from "../roadmaps/types.js";
import type { RoadmapOp } from "../roadmaps/ops.js";
import type { PresetId } from "../roadmaps/presets.js";

export type LoadedRoadmap = { roadmap: Roadmap; issues: readonly Issue[]; role: Role; members: MemberLite[] };

export type JsonSchema = { type?: string; description?: string; enum?: readonly unknown[]; properties?: Record<string, JsonSchema>;
  required?: string[]; additionalProperties?: boolean | JsonSchema; items?: JsonSchema; oneOf?: JsonSchema[]; minimum?: number; maximum?: number };
/** `slide` is the selected alternative; `alts` the others (src/engine/alternatives.ts). */
export interface DocSlide { id: string; slide: Slide; issues: string[]; warnings: string[]; checks: Check[]; alts?: Alts }
/** `workspaceId`: the deck's, when the service loaded it (a linked slide's table must be in it). */
export interface DeckDoc { id: string; name: string; style: Style; theme: Theme; accent: string | null; slides: DocSlide[]; comments: DeckComment[]; workspaceId?: string }
/** A doc as the tools read and write it: its id, its name (its title as plain text) and the doc. */
/** `workspaceId`: the doc's, when loaded (a linked figure's table must be in it). */
export interface DocFile { id: string; name: string; doc: Doc; workspaceId?: string }
export interface Presence { busy?: { by: string; until: number }; editing?: { slideId: string; until: number } }
export type EventWhat = "created" | "updated" | "template" | "moved" | "deleted" | "deck" | "comment";
export interface DeckEvent { slideId: string | null; what: EventWhat; paths: string[] }
export interface PageRefOut { kind: "doc" | "deck" | "roadmap"; id: string }
export interface DeckListItem { deckId: string; name: string; style: Style; slides: number; updated: number; shared: boolean; parent: PageRefOut | null }
export interface WorkspaceItem { workspaceId: string; name: string; role: "owner" | "editor" | "viewer" }
export interface AccountPort {
  email: string;
  callsLeftToday(): Promise<number>;
  /** The user's workspaces, most recently used first. */
  workspaces(): Promise<WorkspaceItem[]>;
  /** One workspace's decks: the one named, else the one most recently used. */
  listDecks(limit: number, cursor: number, workspaceId?: string): Promise<{ workspaceId: string; decks: DeckListItem[]; next?: number }>;
  share(deckId: string, on: boolean): Promise<string | null>;
  newDeckId(): string;
  newDocId(): string;
  /** One workspace's docs: the one named, else the one most recently used. */
  listDocs(limit: number, cursor: number, workspaceId?: string): Promise<{ workspaceId: string; docs: { docId: string; name: string; updated: number; parent: PageRefOut | null }[]; next?: number }>;
  /** Moves a page in its workspace's tree: 'ok', 'foreign' (not found or not readable), or the sentence saying why not. */
  movePage(page: PageRefOut, to: { parent: PageRefOut | null; before?: PageRefOut; after?: PageRefOut }): Promise<"ok" | string>;
  /** The deck's versions, newest first, and the slides their trees name. */
  versions(deckId: string): Promise<Version[]>;
  blobs(deckId: string, hashes: string[]): Promise<{ hash: string; slide: SlideBlob }[]>;
  docVersions(docId: string): Promise<{ n: number; rev: number; by: string; label: string | null; at: number; tree: DocTree }[]>;
  docBlobs(docId: string, hashes: string[]): Promise<{ hash: string; block: Block }[]>;
  docComments(docId: string): Promise<DocComment[]>;
  docComment(docId: string, op: CommentOp, by: string, now: number): Promise<DocComment[] | string>;
  docProposals(docId: string): Promise<import("../docs/proposals.js").DocProposal[]>;
  docProposal(docId: string, op: import("../docs/proposals.js").ProposalOp, by: string, now: number): Promise<import("../docs/proposals.js").DocProposal[] | string>;
  /** add_image: fetch or decode, prepare for its kind, store; refusals are ToolErrors that say what to pass instead. */
  addImage(input: { url?: string; data?: string; domain?: string; kind: ImageKind }): Promise<{ src: string; width: number; height: number; kind: ImageKind; from?: string }>;
  listRoadmaps(limit: number, cursor: number, workspaceId?: string): Promise<{ workspaceId: string; roadmaps: { roadmapId: string; name: string; prefix: string; updated: number; parent: PageRefOut | null }[]; next?: number }>;
  newRoadmapId(): string;
  loadRoadmap(id: string): Promise<LoadedRoadmap | null>;
  saveRoadmap(id: string, op: RoadmapOp, byClient: string): Promise<{ seq: number; changed: Issue[] } | string>;
  createRoadmap(r: { id: string; name: string; prefix: string; preset: PresetId; workspaceId?: string; parent?: PageRefOut }): Promise<"ok" | string>;
  issueDetail(roadmapId: string, issueId: string): Promise<IssueDetail | null>;
  /** An issue's description, stored as a doc file, written from baseRev by the caller's client. */
  putIssueBody(roadmapId: string, issueId: string, body: string, baseRev: number): Promise<{ bodyRev: number } | "conflict" | "foreign" | string>;
  /** A comment by the caller, from the caller's client: the issue's comments after it. */
  addIssueComment(roadmapId: string, issueId: string, text: string, replyTo?: string): Promise<IssueComment[] | "foreign" | string>;
  roadmapEventsSince(roadmapId: string, sinceMs: number): Promise<IssueEvent[] | null>;
}
export interface ToolContext {
  deck: DeckDoc | null;              // set for scope "deck"
  rev: number;                       // the deck's revision when loaded (0 for scope "create")
  roadmap: LoadedRoadmap | null;
  /** The signed-in user's palette (not stored on decks or docs). */
  userLook: UserLook;
  links: { edit: string; share: string | null } | null;
  presence: Presence;
  /** Set for scope "doc": the doc as loaded, and who is editing it by hand (expires at `until`). */
  file: DocFile | null;
  docPresence: { editing?: { by: string; until: number } };
  port: AccountPort;
  jev: JevFn;
  now(): number;
  /** Who is calling, as the user knows them ("Claude Code"): signs what the agent resolves. */
  client?: string;
}
/** "page": a deck or a doc, whichever id the call gives (deckId or docId). */
export type Scope = "account" | "deck" | "create" | "doc" | "createDoc" | "roadmap" | "createRoadmap" | "page";
export interface Annotations { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: false }
/** `label`: the version's label when the write is not a user request (a restore). `workspaceId`: where a new deck goes
    (scope "create" or "createDoc"; else the workspace most recently used). `parent`: the page a new one goes under, in that page's workspace. `file`: the doc to save (scopes "doc" and "createDoc"); `what`: a version's label when
    the write is not a user request, so it stands alone in Versions. */
export interface HandlerOut { result: Record<string, unknown>; deck?: DeckDoc; file?: DocFile; what?: string; events?: DeckEvent[]; named?: boolean; label?: string; workspaceId?: string; parent?: PageRefOut; roadmapCreate?: { name: string; prefix: string; preset: PresetId } }
export interface AnyTool { name: string; title: string; group: string; scope: Scope; description: string; input: JsonSchema; annotations: Annotations;
  run(ctx: ToolContext, input: unknown): Promise<HandlerOut> }
export type ErrorCode = "unauthorized" | "not_found" | "bad_input" | "refused" | "conflict" | "busy" | "quota" | "rate" | "upstream";
export class ToolError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly fix?: string) { super(message); }
}
export function tool<I>(def: Omit<AnyTool, "run"> & { run(ctx: ToolContext, input: I): Promise<HandlerOut> }): AnyTool {
  return { ...def, run: (ctx, input) => def.run(ctx, input as I) };
}
export const READ: Annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const WRITE: Annotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const DESTRUCTIVE: Annotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false };
export const IDEMPOTENT: Annotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
