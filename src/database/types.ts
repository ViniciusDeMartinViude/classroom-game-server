export interface AdminRow {
  id: number;
  username: string;
  password_hash: string;
  created_at: string;
}

export interface TeamRow {
  id: number;
  name: string;
  slug: string;
  created_at: string;
  updated_at: string;
}

export interface TeamTokenRow {
  id: number;
  team_id: number;
  token_hash: string;
  label: string | null;
  created_at: string;
  revoked_at: string | null;
}

export type GameStatus = "unpublished" | "published";

export interface GameRow {
  id: number;
  team_id: number;
  slug: string;
  name: string;
  description: string;
  current_version: string | null;
  maximum_players: number;
  minimum_players: number;
  multiplayer: number;
  leaderboard: number;
  status: GameStatus;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface GameVersionRow {
  id: number;
  game_id: number;
  version: string;
  manifest_json: string;
  storage_path: string;
  archive_hash: string;
  validation_result_json: string;
  created_at: string;
}

export type PublishSessionStatus = "pending" | "consumed" | "expired" | "failed";

export interface PublishSessionRow {
  id: string;
  team_id: number;
  game_slug: string;
  one_time_token_hash: string;
  expires_at: string;
  consumed_at: string | null;
  status: PublishSessionStatus;
  result_json: string | null;
  created_at: string;
}

export interface PublishEventRow {
  id: number;
  publish_session_id: string;
  game_id: number | null;
  event_type: string;
  message: string;
  created_at: string;
}

export interface LeaderboardEntryRow {
  id: number;
  game_id: number;
  room_code: string | null;
  player_name: string;
  score: number;
  lower_is_better: number;
  metadata_json: string | null;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  actor_type: string;
  actor_id: string | null;
  action: string;
  target: string | null;
  details_json: string | null;
  created_at: string;
}
