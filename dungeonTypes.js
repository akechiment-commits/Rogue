/* ダンジョン選択肢。debug は開発時だけ含める（公開ビルドでは入口を出さない）。 */
const BASE_DUNGEON_TYPES = [
  { id:"tutorial",     label:"チュートリアル",     desc:"全3階。道具を使って危機を越え、生きて帰る短い入門ダンジョン", color:"#8f8", maxFloors:3   },
  { id:"beginner",     label:"初心者ダンジョン",   desc:"全10階",                                    color:"#8cf", maxFloors:10  },
  { id:"intermediate", label:"中級者ダンジョン",   desc:"全20階",                                    color:"#fc8", maxFloors:20  },
  { id:"advanced",     label:"上級者ダンジョン",   desc:"全30階",                                    color:"#f88", maxFloors:30  },
  { id:"legend",       label:"超上級者ダンジョン", desc:"全50階・超難度。深淵の禁書を持ち帰れ",      color:"#c84fff", maxFloors:50 },
];
/* 本番ビルドではラベル文字列ごと消えるよう DEV 条件で定義する。 */
const DEBUG_DUNGEON_TYPE = import.meta.env.DEV
  ? { id:"debug",        label:"デバッグダンジョン", desc:"全アイテム・全モンスター配置（テスト用）", color:"#fa0", maxFloors:null }
  : null;

export function getDungeonTypes(isDev) {
  return isDev && DEBUG_DUNGEON_TYPE ? [...BASE_DUNGEON_TYPES, DEBUG_DUNGEON_TYPE] : [...BASE_DUNGEON_TYPES];
}

/* 公開ビルドではデバッグダンジョンの中断セーブ再開を弾く。 */
export function isDebugResumeBlocked(isDev, dungeonType) {
  return !isDev && dungeonType === "debug";
}
