// client と server の両方で使う数値・名前をここにまとめる

/** 開発中（npm run dev）に server が待ち受けるポート */
export const SERVER_PORT = 2567;

/** 第1大陸のルーム名 */
export const WORLD_ROOM_NAME = "world";

/** 1つのルームに入れる最大人数 */
export const WORLD_ROOM_MAX_CLIENTS = 50;

/** プレイヤーの歩く速さ（m/秒） */
export const PLAYER_WALK_SPEED = 7.5;

/** 自動ダッシュの速さ（m/秒） */
export const PLAYER_DASH_SPEED = 10;
/** 冷たい霧（ミストフェアリー）で動きが遅くなっているあいだの、歩く・ダッシュの速さの倍率 */
export const SLOW_SPEED_MULT = 0.5;

/** 同じ方向へ動き続けると、自動ダッシュが始まるまでの時間（秒） */
export const DASH_START_TIME = 1.2;

/** 自動ダッシュにするには、スティックをこの割合以上倒す（0〜1。キーボードは1） */
export const DASH_MIN_TILT = 0.9;

/** 同じ方向とみなす向きの近さ（向きの内積。これ以上なら同じ方向） */
export const DASH_SAME_DIR_DOT = 0.9;

/** 動き出し・止まりで、歩く速さに達する（止まる）までの時間（秒） */
export const MOVE_RAMP_TIME = 0.1;

/** 歩きからダッシュへ加速するときの加速度（m/秒²） */
export const DASH_ACCEL = 10;

/** プレイヤーの仮カプセルの高さ（m） */
export const PLAYER_HEIGHT = 1.8;

/** プレイヤーの仮カプセルの半径（m） */
export const PLAYER_RADIUS = 0.4;

/** 回避で進む距離（m） */
export const DODGE_DISTANCE = 6;

/** 回避にかかる時間（秒） */
export const DODGE_DURATION = 0.25;

/** 回避が終わってから次に回避できるまでの時間（秒） */
export const DODGE_COOLDOWN = 0.6;

// ---- 世界の広さ ----

/** 移動できる範囲（原点から東西南北それぞれ、m）。第1大陸は約2km四方 */
export const WORLD_HALF_SIZE = 1000;

/**
 * 出現位置の中心（m）。王都の中央あたり。
 * 地形図スクリプトの王都（マス x=500、y=878）にあたり、城壁の内側の入れる場所
 */
export const SPAWN_X = 0;
export const SPAWN_Z = -757;

/** 入室したときに出現する範囲の半径（m）。重ならないように少しずらす */
export const SPAWN_RADIUS = 4;

/** 歩いて登れる斜面の最大の角度（度）。これより急な所（崖・渓谷の壁）には入れない */
export const MAX_WALK_SLOPE_DEG = 40;

// ---- マルチプレイの同期 ----

/** 移動の計算を1秒に何回行うか（client と server で同じ値） */
export const SIM_TICK_RATE = 30;

/** 移動の計算1回ぶんの時間（秒） */
export const SIM_DT = 1 / SIM_TICK_RATE;

/** server が全員の位置を配る間隔（ミリ秒） */
export const STATE_PATCH_INTERVAL_MS = 50;

/** ほかのプレイヤーを、どれだけ遅らせて表示するか（ミリ秒）。間を補うために使う */
export const REMOTE_INTERP_DELAY_MS = 100;

/** server がためておける入力の最大数（これを超えたら古いものから捨てる） */
export const MAX_QUEUED_INPUTS = 30;

/** 通信のゆれを吸収するため、server が一度に続けて処理できる入力の数 */
export const INPUT_BURST = 5;

/**
 * server の入力のたまりがこの数を超えたら、1回の計算で2つずつ処理して追いつく。
 * ふだんは1回に1つだけ処理し、ほかのプレイヤーから見た動きを滑らかにする
 */
export const INPUT_CATCHUP_QUEUE = 6;

/**
 * client が入力をまとめて送る間隔（ミリ秒）。
 * Cloudflare の無料プランは受け取るメッセージの数に上限があるため、まとめて回数を減らす
 */
export const INPUT_SEND_INTERVAL_MS = 100;

/** 1つのメッセージに入れてよい入力の最大数（超えたメッセージは捨てる） */
export const MAX_INPUTS_PER_MESSAGE = 10;

/** 1つのメッセージの最大の長さ（文字数。超えたメッセージは捨てる） */
export const MAX_MESSAGE_LENGTH = 2000;

/** 1人の client が1秒に送れるメッセージの上限（超えたら切断） */
export const MAX_MESSAGES_PER_SECOND = 40;

/** この距離（m）以内のもの（ほかのプレイヤー・敵・落ちたアイテム）だけを、その人に送る */
export const VIEW_RADIUS_M = 120;

/**
 * 一度送り始めたものは、VIEW_RADIUS_M よりこの距離（m）だけ遠くなるまで送り続ける。
 * 境目を行ったり来たりして、出たり消えたりしないように
 */
export const VIEW_HYSTERESIS_M = 10;

/** ほかの人・敵・落ちたアイテムの位置と向きを、小数第何位まで送るか（自分の状態は予測に使うので丸めない） */
export const NET_ROUND_DIGITS = 2;

/** server が送っている量（1秒あたりのバイト数）を記録に出す間隔（ミリ秒） */
export const NET_STATS_INTERVAL_MS = 10_000;

/** サーバーへの接続を待つ最大の時間（ミリ秒） */
export const CONNECT_TIMEOUT_MS = 15_000;

// ---- 戦闘（数値はまだ仮。あとで調整する） ----

/** 防御力のうち、ダメージから引く割合（ダメージ＝攻撃力×属性の倍率 − 防御力×この値） */
export const DEFENSE_RATE = 0.5;

/** どんなに防御力が高くても、最低これだけはダメージが入る */
export const MIN_DAMAGE = 1;

/** 属性が有利なときのダメージの倍率（火→風、光⇔闇など） */
export const ELEMENT_STRONG_MULT = 1.5;

/** 属性が不利なときのダメージの倍率（風→火など、有利の逆向き） */
export const ELEMENT_WEAK_MULT = 0.75;

/** 剣士の HP の最大値 */
export const SWORDSMAN_MAX_HP = 100;

/** 剣士の攻撃力 */
export const SWORDSMAN_ATTACK = 20;

/** 剣士の防御力 */
export const SWORDSMAN_DEFENSE = 5;

/** 通常攻撃が届く距離（m。キャラの中心から、相手の体の表面まで） */
export const ATTACK_RANGE = 2.5;

/** 通常攻撃の扇形の広さ（度。向いている方向を中心に左右へ半分ずつ） */
export const ATTACK_ARC_DEG = 120;

/** 通常攻撃をしてから、次の通常攻撃ができるまでの時間（秒） */
export const ATTACK_COOLDOWN = 0.5;

/** 攻撃するとき、この距離（m）以内の敵へ向きを補正する */
export const AIM_ASSIST_RANGE = 5;

/** 向きを補正する最大の角度（度）。これより大きくずれた敵には向き直らない */
export const AIM_ASSIST_MAX_DEG = 60;

/** 攻撃の自動追従：剣士が敵を探す距離（m。敵の端まで。全方向） */
export const AUTO_AIM_MELEE_RANGE = 8;

// ---- 訓練用のかかし ----

/**
 * かかしの位置（m）。王都の北門を出てすぐの、道の東わき（マス x=504、y=812 のあたり）。
 * 城壁の外の、入れる場所
 */
export const SCARECROW_X = 8;
export const SCARECROW_Z = -625;

/** かかしの体の半径（m。当たり判定に使う） */
export const SCARECROW_RADIUS = 0.5;

/** かかしの HP の最大値 */
export const SCARECROW_MAX_HP = 300;

/** かかしの防御力 */
export const SCARECROW_DEFENSE = 4;

/** かかしの HP が 0 になってから、元に戻るまでの時間（秒） */
export const SCARECROW_RESET_SEC = 3;

// ---- 剣士のスキル（数値はまだ仮。あとで調整する） ----

/** 剣士の MP の最大値 */
export const SWORDSMAN_MAX_MP = 50;

/** 戦っていないときの MP の回復の速さ（1秒あたり）。server が計算する */
export const MP_REGEN_PER_SEC = 5;

/** 戦っていないときの HP の回復の速さ（1秒あたり、最大 HP に対する割合） */
export const HP_REGEN_RATE_PER_SEC = 0.03;

/** 攻撃を当てた・受けたあと、この秒数のあいだは「戦っている」とみなして回復しない */
export const REGEN_IDLE_SEC = 5;

/** 倒れてから、王都の転移の石碑の前で復活するまでの時間（秒） */
export const PLAYER_RESPAWN_SEC = 5;

/** 王都の転移の石碑の位置（m）。復活の出現位置（SPAWN_X, SPAWN_Z）のすぐ北。石碑の一覧は steles.ts */
export const STELE_X = SPAWN_X;
export const STELE_Z = SPAWN_Z + 6;

/** 剣士の通常攻撃：攻撃力の倍率（スキルの威力の目安は、この「通常攻撃1回」の何倍かで決める。shared/skillPower.ts） */
export const SWORD_ATTACK_POWER = 1;

/** 斬り払い：MP の消費、待ち時間（秒）、1回ごとの攻撃力の倍率 */
export const SLASH_MP_COST = 5;
export const SLASH_COOLDOWN = 3;
export const SLASH_POWER = 2.2;

/** 斬り払い：届く距離（m）、扇形の広さ（度）、斬る回数、2回目までの間（秒） */
export const SLASH_RANGE = 3;
export const SLASH_ARC_DEG = 150;
export const SLASH_HITS = 2;
export const SLASH_HIT_INTERVAL = 0.25;

/** 踏み込み斬り：MP の消費、待ち時間（秒）、攻撃力の倍率 */
export const THRUST_MP_COST = 6;
export const THRUST_COOLDOWN = 2.5;
export const THRUST_POWER = 3.4;

/** 踏み込み斬り：進む距離（m） */
export const THRUST_DISTANCE = 4;

/** 踏み込み斬り：敵の体の表面からこの距離（m）まで近づいたら止まる */
export const THRUST_STOP_GAP = 1;

/** 踏み込み斬り：進むときに入れない場所を確かめる間隔（m） */
export const THRUST_STEP = 0.5;

/** 踏み込み斬り：斬る距離（m）と扇形の広さ（度） */
export const THRUST_RANGE = 2.5;
export const THRUST_ARC_DEG = 90;

// ---- 魔道士（B8。数値はまだ仮。あとで調整する） ----

/** 魔道士の HP・攻撃力・防御力・MP の最大値（打たれ弱いかわりに、遠くから魔法で戦う） */
export const MAGE_MAX_HP = 70;
export const MAGE_ATTACK = 22;
export const MAGE_DEFENSE = 2;
export const MAGE_MAX_MP = 100;

// ---- 新しい4職業（E1。数値はまだ仮。あとで調整する） ----

/** 剣闘士（大剣）：丈夫で攻撃が重い */
export const GLADIATOR_MAX_HP = 120;
export const GLADIATOR_ATTACK = 24;
export const GLADIATOR_DEFENSE = 6;
export const GLADIATOR_MAX_MP = 40;
/** 盗賊（双剣）：打たれ弱いが身軽 */
export const THIEF_MAX_HP = 80;
export const THIEF_ATTACK = 18;
export const THIEF_DEFENSE = 3;
export const THIEF_MAX_MP = 60;
/** 狩人（弓）：遠距離火力 */
export const HUNTER_MAX_HP = 80;
export const HUNTER_ATTACK = 21;
export const HUNTER_DEFENSE = 3;
export const HUNTER_MAX_MP = 60;
/** 聖職者（楽器）：支援と回復。MP が多い */
export const CLERIC_MAX_HP = 85;
export const CLERIC_ATTACK = 14;
export const CLERIC_DEFENSE = 4;
export const CLERIC_MAX_MP = 110;

/** 魔道士は、戦っている間も MP が少し回復する（魔力弾を撃ち続けられるように。1秒あたり） */
export const MAGE_COMBAT_MP_REGEN = 2;

/** 魔力弾（通常攻撃）：MP の消費、次に撃てるまでの時間（秒）、攻撃力の倍率 */
export const MAGIC_BOLT_MP_COST = 1;
export const MAGIC_BOLT_COOLDOWN = 0.6;
export const MAGIC_BOLT_POWER = 0.9;

/** 魔力弾：飛ぶ速さ（m/秒）、届く距離（m）、弾の半径（m） */
export const MAGIC_BOLT_SPEED = 26;
export const MAGIC_BOLT_RANGE = 20;
export const MAGIC_BOLT_RADIUS = 0.3;

/** 火球（スキル1）：MP の消費、待ち時間（秒）、攻撃力の倍率 */
export const FIREBALL_MP_COST = 12;
export const FIREBALL_COOLDOWN = 4;
export const FIREBALL_POWER = 3.3;

/** 火球：飛ぶ速さ（m/秒）、届く距離（m）、弾の半径（m）、当たった場所で爆発する半径（m） */
export const FIREBALL_SPEED = 18;
export const FIREBALL_RANGE = 24;
export const FIREBALL_RADIUS = 0.45;
export const FIREBALL_BLAST_RADIUS = 3;

/** 瞬間移動（スキル2）：MP の消費、待ち時間（秒）、移動する距離（m） */
export const BLINK_MP_COST = 8;
export const BLINK_COOLDOWN = 5;
export const BLINK_DISTANCE = 8;

/**
 * 瞬間移動・魔法の弾が壁に当たるかを確かめる間隔（m）。これ以上の厚みの壁は、すり抜けない
 * （壁の角をかすめるだけの、これより短い欠けは見のがす）
 */
export const MAGIC_PATH_STEP = 0.1;

/** 魔道士が攻撃・スキルを使うときの向きの補正（遠くまで飛ぶので、遠い相手まで・ずれは小さめ） */
export const MAGE_AIM_ASSIST_RANGE = 16;
export const MAGE_AIM_ASSIST_MAX_DEG = 25;

// ---- レベルと経験値（数値はまだ仮。あとで調整する） ----

/** レベルの上限 */
export const MAX_LEVEL = 35;

/** Lv1 から Lv2 に上がるのに必要な経験値 */
export const LEVEL_EXP_BASE = 10;

/** 必要な経験値の増え方（次に必要な経験値＝LEVEL_EXP_BASE × レベルのこの値乗） */
export const LEVEL_EXP_GROWTH = 1.4;

/** Lv1 から最大レベルまでで、基本の最大HPが増える割合（0.2 ＝ 最大レベルで 1.2 倍。レベルに比例して増える）。攻撃・防御はステータスで上げる */
export const LEVEL_HP_GROWTH = 0.2;

// ---- 進み具合の保存 ----

/** 合言葉（トークン）の長さ（乱数のバイト数。文字にすると 4/3 倍） */
export const SAVE_TOKEN_BYTES = 24;

/** 変わった記録をまとめて保存する間隔（ミリ秒）。退室したときは、すぐ保存する */
export const SAVE_INTERVAL_MS = 5000;

/** 同じ合言葉で別の画面から入ったため、古い接続を切るときの理由コード */
export const CLOSE_CODE_REPLACED = 4001;

/** 洞窟に入るため、外の部屋の接続を切るときの理由コード（client は洞窟の部屋へつなぎ直す） */
export const CLOSE_CODE_TO_CAVE = 4002;

/** 洞窟の部屋に入れない（記録がその洞窟に預けられていない）ときの理由コード（client は外の部屋へ戻る） */
export const CLOSE_CODE_CAVE_DENIED = 4003;

/** 名前の最大の文字数（最小は1文字） */
export const PLAYER_NAME_MAX = 12;

/** はじめての人の名前の頭につける言葉（後ろに4桁の数字をつける） */
export const PLAYER_NAME_PREFIX = "冒険者";

/** 装備の品質（★）の最大と、強化の段階の最大（B4・B5 で使う。仮の値） */
export const EQUIP_MAX_QUALITY = 5;
export const EQUIP_MAX_PLUS = 10;

// --- 剣闘士（大剣）と盗賊（双剣）の攻撃・スキル（仮の値。当たりとダメージは server が決める） ---

/** 剣闘士の通常攻撃：遅く重い横振り（待ち時間・攻撃力の倍率・届く距離 m・扇形の広さ 度） */
export const GLADIATOR_ATTACK_COOLDOWN = 1;
export const GLADIATOR_ATTACK_POWER = 2.2;
export const GLADIATOR_ATTACK_RANGE = 3;
export const GLADIATOR_ATTACK_ARC_DEG = 150;
/** 薙ぎ払い：前方の広い範囲を大きく薙ぐ */
export const SWEEP_MP_COST = 6;
export const SWEEP_COOLDOWN = 4;
export const SWEEP_POWER = 4.8;
export const SWEEP_RANGE = 4;
export const SWEEP_ARC_DEG = 200;
/** 跳躍斬り：前へ跳び（壁の手前で止まる）、着地点の周り LEAP_RADIUS（m）に当てる */
export const LEAP_MP_COST = 8;
export const LEAP_COOLDOWN = 6;
export const LEAP_POWER = 5.8;
export const LEAP_DISTANCE = 6;
export const LEAP_RADIUS = 3.5;

/** 盗賊の通常攻撃：速い2連撃（1撃ごとの攻撃力の倍率。2撃目までの時間 秒） */
export const THIEF_ATTACK_COOLDOWN = 0.45;
export const THIEF_ATTACK_POWER = 0.8;
export const THIEF_ATTACK_HITS = 2;
export const THIEF_ATTACK_HIT_INTERVAL = 0.12;
export const THIEF_ATTACK_RANGE = 2.5;
export const THIEF_ATTACK_ARC_DEG = 120;
/** 連斬：短い間に3回斬る */
export const FLURRY_MP_COST = 5;
export const FLURRY_COOLDOWN = 3;
export const FLURRY_POWER = 2.2;
export const FLURRY_HITS = 3;
export const FLURRY_HIT_INTERVAL = 0.12;
export const FLURRY_RANGE = 2.8;
export const FLURRY_ARC_DEG = 120;
/** 回り込み：近くの敵の背後（敵の体の外から GAP m）へ移る。探す距離 RANGE（m） */
export const FLANK_MP_COST = 4;
export const FLANK_COOLDOWN = 4;
export const FLANK_RANGE = 8;
export const FLANK_GAP = 0.8;

// --- 狩人（弓）の攻撃・スキル（仮の値。矢の数は数えない。当たりとダメージは server が決める） ---

/** 矢（通常攻撃）：待ち時間（秒）、攻撃力の倍率、飛ぶ速さ（m/秒）、届く距離（m）、矢の半径（m） */
export const ARROW_COOLDOWN = 0.7;
export const ARROW_POWER = 1.3;
export const ARROW_SPEED = 40;
export const ARROW_RANGE = 30;
export const ARROW_RADIUS = 0.2;
/** 自動追従で向く距離（m）。矢の射程の中の敵に向く */
export const HUNTER_AIM_RANGE = ARROW_RANGE;
/** 速射：3本を続けて撃つ（1本ごとの攻撃力の倍率、次の矢までの時間 秒） */
export const RAPID_MP_COST = 6;
export const RAPID_COOLDOWN = 4;
export const RAPID_POWER = 1.9;
export const RAPID_SHOTS = 3;
export const RAPID_INTERVAL = 0.14;
/** 後方跳び：向きと反対へ跳び（壁・崖の手前で止まる）、跳んだあと矢を1本撃つ */
export const BACKSTEP_MP_COST = 5;
export const BACKSTEP_COOLDOWN = 5;
export const BACKSTEP_DISTANCE = 6;
export const BACKSTEP_POWER = 0.9;
