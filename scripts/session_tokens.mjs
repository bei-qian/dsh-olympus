#!/usr/bin/env node
/**
 * session_tokens.mjs — 会话 token / 步数统计（零依赖 Node，仅 stdlib：node:fs / node:path / node:zlib）。
 *
 * 用途：解压一个会话树里的 `session.v4.jsonl.zstd`，逐行解析 JSONL，只聚合
 *   `type === "assistant/message"` 且带 `usage` 的记录，输出「步数 + token 用量 + 峰值上下文」。
 * 把 issue #25 §复现 里的一次性 inline 统计沉淀为可复用、可回归的度量（R3 L0 确定性指标）。
 *
 * 口径（与 issue #25 §复现 内联脚本逐项一致；字段别名见括号）：
 *   steps            带 usage 的 assistant/message 记录条数            (= inline steps)
 *   inputTokens      所有步 usage.inputTokens 之和                     (= inline freshIn)
 *   cacheReadTokens  所有步 usage.cacheReadTokens 之和                 (= inline cacheRead)
 *   outputTokens     所有步 usage.outputTokens 之和                    (= inline out)
 *   effectiveIn      inputTokens + cacheReadTokens                     (= inline effectiveIn；注意≠usage.totalTokens)
 *   peakContext      每步 (inputTokens + cacheReadTokens) 的最大值     (= 每步 effectiveIn 的 max)
 *
 * 缓存失效口径（story-096，**C 口径**；语义真源 = epic-033〈指标口径〉，逐条对应）：
 *   cacheMissTurns        「失效 turn」的个数
 *   cacheMissInputTokens  这批 turn 的**整个 turn** usage.inputTokens 合计（turn 级合计，不是首步那一行）
 *   cacheMissRatioPct     cacheMissInputTokens / inputTokens × 100，**2 位小数精度**（JSON `number`，非字符串）
 *     · **精度表述（story-098 AC1 / 复核 N-1）**：JSON number **无法保留尾零**，故 `0` / `50` / `81.82` 都是
 *       **正确输出**；「2 位小数精度」只约束**数值**舍入到 0.01（`Math.round(x * 100) / 100`），
 *       **不约束字面量形态**——不得要求 `50.00` 这种「2 位小数字符串」，也不得因输出 `50` 判错。
 *     · **术语**（与 epic-033〈术语精确定义〉同一套语义）：
 *       - **带 usage 步**：`type === 'assistant/message'` 且 `usage` 存在的记录。
 *       - **turn 首步**：该 turn 内**第一条带 usage 的 `assistant/message`**。
 *       - **首 turn**：该会话文件内**按记录顺序第一个带 usage 步的 turn**（不是 `data.turn === 1`）。
 *     · **失效判据 = C**：**非首 turn**，且该 turn 的**首步** `cacheReadTokens === 0`。
 *       不是「turn 内合计 === 0」（A 口径，真实数据判 0%、门形同虚设，已废弃），
 *       也不是「turn 内任一步 === 0」（B 口径，会把多步 turn 的一步抖动高报为整体失效，实测约为 C 的 3 倍）。
 *     · 一个 turn 若**没有任何**带 usage 的步 → **没有首步**，**不参与失效判定**（≠「首步 cr=0」）。
 *     · **首 turn 排除**：每个会话文件各自排掉自己的首 turn（冷启动无缓存可读，属预期，不是失效）；
 *       排除粒度 = **每个会话文件**，不是整个 target。目录 target 下每个子会话文件各排掉自己那一个。
 *       **排除时必须跳过「无 usage 的 turn」**：若 turn1 全无 usage、turn2 才是首个带 usage 的 turn，则被排除的是 turn2。
 *     · 分母 = 该 target 的 inputTokens 合计；目录聚合时 `cacheMissTurns` / `cacheMissInputTokens` 跨文件求和，
 *       `cacheMissRatioPct` 用「合计失效 input ÷ 合计 inputTokens」**重算**，不取各文件百分比的平均。
 *     · `inputTokens === 0` 时 `cacheMissRatioPct` 记为 0（不产生 NaN / Infinity）。
 *
 * 可判定域双指标（story-099 / 复核 N-R2-3；**门的判据真源**）：
 *   judgeableInputTokens          **可判定 turn** 的 `usage.inputTokens` 合计（跨文件求和）
 *   cacheMissRatioOfJudgeablePct  cacheMissInputTokens / judgeableInputTokens × 100，**2 位小数精度**（JSON `number`，非字符串）
 *     · **可判定 turn** = 排掉**每个会话文件**的首 turn 之后、**参与失效判定**的那些 turn（C 口径，见上）。
 *       例：单文件「turn1 = 1000 input（首 turn，排除）、turn2 = 500 input（可判定）」→ `judgeableInputTokens === 500`（不是 1500）。
 *     · **门的判据真源 = `cacheMissRatioOfJudgeablePct`**：全量分母 `cacheMissRatioPct` 会把「根本无法判定的输入」
 *       掺进分母（真实数据里 71.5% 的 input 被首 turn 排除），于是门在真实数据上判 PASS 而可判定域已超阈值——
 *       这是「分母稀释」，不是「没失效」。故门改按可判定域判红（默认阈值仍 10%），
 *       `cacheMissRatioPct` 继续输出、语义与数值**完全不变**（向后兼容，不删不改）。
 *     · `judgeableInputTokens === 0` 时该字段记 0 且**不触发门**（不除零、不把「无可判定 turn」的文件判红）。
 *     · 跨文件重算：`judgeableInputTokens` 求和、`cacheMissRatioOfJudgeablePct` 用「合计失效 input ÷ 合计可判定 input」
 *       重算，**不是**各文件百分比的算术平均。
 *
 * **`cacheReadTokens` 字段缺失 ≡ 0**（story-099 / 复核 N-R2-1；**口径硬约束**）：
 *   `usage` 里**没有** `cacheReadTokens` 键 ≡ `cacheReadTokens === 0`，即该步的 cr 读作 0（实现走 `toInt(undefined) → 0`）。
 *   · **依据**：真实数据（332 文件冻结快照）中缺该字段的记录**全部**满足 `totalTokens === inputTokens + outputTokens`，
 *     而带该字段的记录**全部**满足 `totalTokens === inputTokens + outputTokens + cacheReadTokens`——
 *     即缺字段 = 该 provider 记录未报缓存读，「无缓存可读」与 0 自洽，把缺字段读作 0 在语义上站得住。
 *   · **不得**把缺字段的记录当作「无 usage」跳过：真实数据里 100% 的失效 turn 都由这条路径驱动，
 *     跳过会让失效静默消失（`--self-test` 的 `ac6-missing-field` / `ac6-explicit-zero` 对照 fixture 锁定该路径：
 *     缺字段与显式 `cacheReadTokens: 0` 的判定结果必须**完全一致**）。
 *
 * turn 边界定义（story-096 AC1；依据 /tmp 冻结快照取证，见下「取证」）：
 *   `turn/start` 记录标记一个 turn 的开始，`data.turn` 为其编号；`turn/end` 标记结束。
 *   带 `usage` 的 `assistant/message` 记录归属「它之前最近的一条 `turn/start`」所在的 turn。
 *   **不依赖编号单调、不依赖从 1 起**：`data.turn` 不连续（1,2,4）或不从 1 起（5,6）都正常工作（只看出现顺序）。
 *   **编号重复（1,2,2）或回退（1,2,1）→ 直接抛错**（含 `文件:行号`，exit 1），**不得**用 Map 静默合并：
 *   静默合并会把两组不同 turn 的数据算成一个，产出无声错误的数字（epic-033〈判据 3〉）。
 *   不采用 `data.turn` 之外的候选（如「assistant/message 出现序号」）：序号近似会把同一 turn 内的多步误拆成多个 turn，
 *   使「turn 首步」锚点失真；也不采用 `step/start`：step 是 turn 内的细分，粒度更细于口径。
 *
 * 两条防御分支（真实数据触发次数均为 0，但必须有确定性 fixture，否则一旦触发就是静默算错）：
 *   ① **首个 `turn/start` 之前的 usage**：自成一组（内部键 `__before_first_turn__`），
 *      按记录顺序排在所有 turn 之前，因此它就是该文件的「首 turn」→ **被排除**；
 *      随后的 turn#1 **独立判定**（不再与 pre-turn 合并，pre-turn 的 cr 不会掩盖 turn#1 的 cr）。
 *   ② **有 usage 但整个文件无 `turn/start`**：按**单 turn 处理且不排除**——该文件的 usage 全部归入同一个 turn，
 *      它同时也是可被判定的失效对象（3 步全 `cr=0` → 判出 100% 失效）。
 *      选择理由（Lead 裁决）：误报可见、漏报静默；真实数据该情形为 0，但漏报比误报危险。
 *
 * 取证（AC1 / AC15：冻结快照，非活目录）：
 *   快照 = `cp -a ~/.dsh/sessions/--Users-beiqian-Documents-Project-zhishui2.0-- /tmp/dev3-snap-zhishui2.0`
 *   文件清单 sha256 = 73b8d13d…（329 个 session.v4.jsonl.zstd），内容指纹 sha256 = 7ed58d5e…。
 *   独立探针（未复用本脚本逻辑）结果：329 文件全部含 `turn/start`，`turn/start` 共 797 个；
 *   `amBeforeFirstTurn=0`、`noTurnWithUsage=0`、`nonMono=0`、`startNotOne=0`、`dupTurn=0`、`turnBack=0`；
 *   `turnsNoUsage=7`（存在无 usage 的 turn，故首 turn 排除必须跳过它们）；inputTokens 合计 27,838,002。
 *   同快照三口径：A=0 turn/0%、B=29 turn/4,421,283/15.88%、**C=11 turn/1,476,930/5.31%**。
 *   **纪律（复核 M-10 / story-098 AC3）**：对 `~/.dsh/sessions/` 的取证**必须**先 `cp -a` 到 `/tmp` 冻结快照并记
 *   `sha256`（`shasum -a 256 <快照>/…`）；**活目录的数字不可作为结论**——本会话正在写入该目录，
 *   文件数与 turn 数会随时间漂移，两次读数不一致不代表实现有问题，也不代表实现没问题。
 *   快照 = 冻结的内容（可被他人按同一 hash 复核），活目录 = 一个正在变化的窗口。
 *
 * 缓存失效比例阈值门（story-097；默认 10%）：
 *   默认阈值 = `DEFAULT_CACHE_MISS_RATIO_PCT = 10`（比例，单位 %；常量定义在 `SESSION_FILE` 旁，源码一眼可查）。
 *   `--cache-miss-ratio <pct>` 覆盖默认阈值；`<pct>` 必须是 **合法域 `(0, 100]` 内的有限数字**（可带小数）。
 *   **`0` 不允许**（复核 M-4 / epic-033〈决策记录〉7）：`pct >= 0` 会让任何非空会话恒判红，与「零容忍」语义相反；
 *   零容忍请用**极小正值**（如 `0.01`）。传 `0`（含 `0.0` / `-0`）→ **exit 1 + 人类可读原因**，
 *   **不判红**（不打印 `CACHE MISS GATE: FAIL` 充当结果）、**不静默回落默认值**、**不静默当 0**。
 *   其余非法值（非数字 / 负数 / > 100 / 缺值）同样一律 exit 1 并给出人类可读原因。
 *   判定边界取 **`>=`**：`cacheMissRatioOfJudgeablePct >= 阈值` 判红。理由：阈值是「可容忍上限」，比例恰好触到上限时
 *   失效规模已到该看的地方，护栏宁可早报一次也不把「恰好等于」当健康（`>` 会让 `== 阈值` 静默放过）。
 *   **判据 = 可判定域比例**（story-099 / 复核 N-R2-3，见上「可判定域双指标」）：全量 `cacheMissRatioPct` 会被
 *   不可判定输入稀释，不再决定门的结果；两个比例**都在报告里输出**，FAIL 行同时打印二者，便于人判读「是哪种口径超的」。
 *   **比较用未舍入真值**（AC13 方案 1，见 `rawCacheMissRatioOfJudgeablePct()`）：报告值只作 2 位小数展示，
 *   门比较走 `cacheMissInputTokens / judgeableInputTokens × 100` 的未舍入值。否则阈值带 3 位小数时会失真：
 *   真值 10.0015% 对阈值 10.001 假绿、真值 9.996% 被抬成 10 后对默认 10% 假红（复核 M-3）。
 *   `judgeableInputTokens === 0`（无可判定 turn）**不触发门**（不除零、不判红），与指标口径「分母为 0 记 0」一致。
 *   门结果固定打印到 **stderr**（stdout 保持纯 JSON / 纯统计，便于机读），固定前缀：
 *     `CACHE MISS GATE: PASS` / `CACHE MISS GATE: FAIL`；FAIL 行同时打印可判定域比例、全量比例与阈值。
 *
 * **机读用法（story-097 / 复核 M-8，调用方必读）**：
 *   门行走 stderr，因此 JSON 消费者有两条硬约束：
 *   ① **取 JSON 必须用 `2>/dev/null`**，并且**用 `PIPESTATUS` / 直接检查进程退出码**判读门结果——
 *      `node scripts/session_tokens.mjs <target> --json 2>/dev/null | node -e '…JSON.parse…'` 的管道退出码是
 *      **下游 node 的**，门判 FAIL（脚本 exit 1）会被管道**吞掉**；要看真实退出码须
 *      `… --json 2>/dev/null | cat; echo ${PIPESTATUS[0]}` 或先重定向再 `echo $?`。
 *   ② **`2>&1` 会把门行混进 JSON**：合并后 `JSON.parse` 必然失败（stderr 的门行插在 JSON 前面）。
 *
 * 用法：
 *   node scripts/session_tokens.mjs <target> [--json] [--cache-miss-ratio <pct>]
 *   node scripts/session_tokens.mjs --self-test
 *   node scripts/session_tokens.mjs --help
 *
 *   <target> 可接受两种输入：
 *     1) 会话树「目录」：递归查找其下所有 `session.v4.jsonl.zstd`（一个会话树 = Lead 会话 + 各成员子会话），
 *        把这些文件的 usage 合并聚合（与 issue #25 §复现 的「一个会话树」收集范围一致）；
 *     2) 直接指向「单个」`session.v4.jsonl.zstd` 文件。
 *   相对路径按当前工作目录解析。
 *
 * 运行时依赖：Node ≥ 22.15（需要 `zlib.zstdDecompressSync`；自测另需 `zlib.zstdCompressSync`）。
 * 退出码：0 = 正常 / 自测通过 / 门判 PASS；1 = 用法错误、路径/文件/解析错误、self-test 失败，
 *   或**缓存失效比例门判 FAIL**（`CACHE MISS GATE: FAIL`）。
 *   坏路径 / 坏文件一律给出人类可读原因（含路径/行号）到 stderr，不以裸异常栈作为唯一输出。
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, isAbsolute, basename } from 'node:path';
import * as zlib from 'node:zlib';

const SESSION_FILE = 'session.v4.jsonl.zstd';

/**
 * 缓存失效比例阈值门的默认阈值（story-097）：**10%**。
 * 口径 = `cacheMissRatioPct`（失效 input 占该会话 inputTokens 的百分比），比例跨会话可比。
 * 判定取 `>=`（见文件头「缓存失效比例阈值门」）。可用 `--cache-miss-ratio <pct>` 覆盖。
 */
const DEFAULT_CACHE_MISS_RATIO_PCT = 10;

/** 门的固定前缀（机器判读锚点；不得改动，self-test 与调用方按此匹配）。 */
const GATE_PASS_PREFIX = 'CACHE MISS GATE: PASS';
const GATE_FAIL_PREFIX = 'CACHE MISS GATE: FAIL';

/** 临时目录根（不引入 os 模块，遵守「仅 node:fs / node:path / node:zlib」约束）。 */
function tmpBase() {
  return process.env.TMPDIR || process.env.TMP || process.env.TEMP || '/tmp';
}

/** 非负安全整数化；非法/缺失归一为 0，避免 NaN 污染累加。 */
function toInt(x) {
  const n = Number(x);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}

/** 解压单个 zstd 文件为 utf8 文本；失败抛带路径的清晰错误。 */
function decompressFile(file) {
  if (typeof zlib.zstdDecompressSync !== 'function') {
    throw new Error(`当前 Node 不支持 zstd（需 Node ≥ 22.15，zlib.zstdDecompressSync 不可用）；当前 ${process.version}`);
  }
  let buf;
  try {
    buf = readFileSync(file);
  } catch (e) {
    throw new Error(`无法读取文件: ${file}: ${e.message}`);
  }
  try {
    return zlib.zstdDecompressSync(buf).toString('utf8');
  } catch (e) {
    throw new Error(`无法解压（非 zstd / 截断或损坏？）: ${file}: ${e.message}`);
  }
}

/** 递归查找目录下所有 session.v4.jsonl.zstd（深度优先，结果排序稳定）。 */
function findZstdFiles(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch (e) {
      throw new Error(`无法读取目录: ${d}: ${e.message}`);
    }
    for (const ent of entries) {
      const full = join(d, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (ent.isFile() && ent.name === SESSION_FILE) out.push(full);
    }
  }
  return out.sort();
}

/**
 * 聚合一个 target（会话树目录 或 单个 .zstd 文件）。
 * 返回 { steps, inputTokens, cacheReadTokens, outputTokens, effectiveIn, peakContext, files }。
 * 坏路径 / 坏文件 / 非法 JSONL 抛清晰错误（带路径 + 行号）。
 */
function aggregatePath(target) {
  const p = isAbsolute(target) ? target : resolve(process.cwd(), target);
  if (!existsSync(p)) throw new Error(`路径不存在: ${p}`);
  let st;
  try {
    st = statSync(p);
  } catch (e) {
    throw new Error(`无法访问路径: ${p}: ${e.message}`);
  }

  let files;
  if (st.isDirectory()) {
    files = findZstdFiles(p);
    if (files.length === 0) throw new Error(`目录下未找到 ${SESSION_FILE}: ${p}`);
  } else {
    files = [p];
  }

  let steps = 0;
  let inputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let peakContext = 0;
  let cacheMissTurns = 0;
  let cacheMissInputTokens = 0;
  // 可判定域（story-099 / N-R2-3）：参与失效判定的那些 turn（= 排掉每文件首 turn 后的 withUsage）的 input 合计。
  let judgeableInputTokens = 0;

  for (const f of files) {
    const text = decompressFile(f);
    const lines = text.split('\n');
    // turn 分组：按本文件内的 turn 边界累计（数组保序 = turn 出现顺序，不用 Map 以免按编号合并）。
    // 首 turn 排除的粒度是「每个会话文件」，故分组表必须逐文件新建。
    /** @type {{key:string,line:number,steps:number,inputTokens:number,firstStepCacheRead:number|null}[]} */
    const turnGroups = [];
    let curGroup = null; // null = 首个 turn/start 之前的记录
    let sawTurnStart = false; // 本文件是否出现过 turn/start（AC12② 分支判定）
    let anonTurn = 0; // 无 data.turn 的 turn/start 兜底编号（仍按出现顺序分组）
    let prevTurnNo = null; // 上一个 turn/start 的 data.turn，用于重复 / 回退检测
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue; // 跳过空行（含尾部空行）
      let obj;
      try {
        obj = JSON.parse(line);
      } catch (e) {
        // 逐条容错但绝不静默吞掉：指出文件 + 行号并以非零退出，避免口径悄悄漂移。
        throw new Error(`JSON 解析失败: ${f}:第 ${i + 1} 行: ${e.message}`);
      }
      if (!obj) continue;
      if (obj.type === 'turn/start') {
        // turn 边界（AC1 取证结论）：turn/start 开启一个 turn，data.turn 为其编号。
        sawTurnStart = true;
        const t = obj.data && obj.data.turn;
        if (typeof t === 'number') {
          // 判据 3 鲁棒性（AC14）：编号重复 / 回退必须抛错，不得静默合并成同一 turn。
          // 不连续（1,2,4）与不从 1 起（5,6）合法——判定只看「出现顺序」，不依赖编号单调或起始值。
          if (prevTurnNo !== null && t === prevTurnNo) {
            throw new Error(
              `turn 编号重复: ${f}:第 ${i + 1} 行: data.turn=${t} 与上一条 turn/start 相同（第 ${curGroup ? curGroup.line : '?'} 行）；` +
                '重复编号会被静默合并成同一 turn 而产出无声错误的数字，故拒绝继续',
            );
          }
          if (prevTurnNo !== null && t < prevTurnNo) {
            throw new Error(
              `turn 编号回退: ${f}:第 ${i + 1} 行: data.turn=${t} 小于上一条 turn/start 的 ${prevTurnNo}；` +
                'turn 编号必须按出现顺序单调递增（可不连续、可不从 1 起），回退会让 turn 边界错乱，故拒绝继续',
            );
          }
          prevTurnNo = t;
        }
        curGroup = { key: typeof t === 'number' ? 'turn#' + t : 'anon#' + (anonTurn += 1), line: i + 1, steps: 0, inputTokens: 0, firstStepCacheRead: null };
        turnGroups.push(curGroup);
        continue;
      }
      if (obj.type !== 'assistant/message') continue; // 忽略非 assistant/message 记录
      const usage = (obj.data && obj.data.usage) || obj.usage; // 真实录音在 data.usage
      if (!usage) continue; // 带 assistant/message 但无 usage 的记录不计步

      const it = toInt(usage.inputTokens);
      const cr = toInt(usage.cacheReadTokens);
      const ot = toInt(usage.outputTokens);
      steps += 1;
      inputTokens += it;
      cacheReadTokens += cr;
      outputTokens += ot;
      const eff = it + cr; // 每步 effectiveIn
      if (eff > peakContext) peakContext = eff;

      // 防御分支①（AC12）：首个 turn/start 之前的 usage 自成一组，按记录顺序排在所有 turn 之前
      // → 它就是本文件的「首 turn」（被排除），随后的 turn#1 独立判定，不被它掩盖。
      if (curGroup === null) {
        curGroup = { key: '__before_first_turn__', line: i + 1, steps: 0, inputTokens: 0, firstStepCacheRead: null };
        turnGroups.push(curGroup);
      }
      curGroup.steps += 1;
      curGroup.inputTokens += it; // turn 级合计（cacheMissInputTokens 用的就是它）
      if (curGroup.firstStepCacheRead === null) curGroup.firstStepCacheRead = cr; // 「turn 首步」
    }

    // 失效判定（C 口径）+ 首 turn 排除。
    // 首 turn = 本文件内**按记录顺序第一个带 usage 步的 turn**——故先滤掉「无 usage 步」的 turn，
    // 再排掉过滤后的第一个（AC11：turn1 全无 usage 时，被排除的是 turn2）。
    const withUsage = turnGroups.filter((g) => g.steps > 0);
    // 防御分支②（AC12，Lead 裁决）：整个文件无 turn/start → 按**单 turn 处理且不排除**（误报可见、漏报静默）。
    const judged = sawTurnStart ? withUsage.slice(1) : withUsage;
    for (const g of judged) {
      // 可判定域分母（story-099）：凡进入判定的 turn，其整个 turn 的 inputTokens 都计入
      // ——与 cacheMissInputTokens 的分子同粒度（turn 级合计），否则比例会跨粒度失真。
      judgeableInputTokens += g.inputTokens;
      if (g.firstStepCacheRead === 0) {
        cacheMissTurns += 1;
        cacheMissInputTokens += g.inputTokens;
      }
    }
  }

  return {
    steps,
    inputTokens,
    cacheReadTokens,
    outputTokens,
    effectiveIn: inputTokens + cacheReadTokens,
    peakContext,
    cacheMissTurns,
    cacheMissInputTokens,
    // 分母为 0 的边界：不除零、不产生 NaN / Infinity。
    // 只做「报告值」舍入到 2 位小数精度；门比较一律用未舍入真值（见 rawCacheMissRatioPct，AC13）。
    cacheMissRatioPct: inputTokens === 0 ? 0 : Math.round((cacheMissInputTokens / inputTokens) * 10000) / 100,
    // 可判定域双指标（story-099，追加语义；上面三字段语义与数值一律不变）。
    // `inputTokens === 0` 时自然也是 0（无可判定 turn）；`judgeableInputTokens === 0` 时比例为 0，不除零。
    judgeableInputTokens,
    cacheMissRatioOfJudgeablePct:
      judgeableInputTokens === 0 ? 0 : Math.round((cacheMissInputTokens / judgeableInputTokens) * 10000) / 100,
    files: files.length,
  };
}

/**
 * 未舍入的失效比例真值（AC13 方案 1）：直接由整数 `cacheMissInputTokens / inputTokens` 求得，
 * **不**复用已舍入到 2 位的 `cacheMissRatioPct`。
 * 理由（复核 M-3）：在 2 位小数上比较会让真值 10.0015% 对阈值 10.001 假绿、真值 9.996% 被抬成 10
 * 后对默认 10% 假红。门与断言一律走本函数。
 */
function rawCacheMissRatioPct(stat) {
  if (stat.inputTokens === 0) return 0; // 分母为 0 边界：记 0，不产生 NaN / Infinity
  return (stat.cacheMissInputTokens / stat.inputTokens) * 100;
}

/**
 * 未舍入的**可判定域**失效比例真值（story-099 / N-R2-3；M-3 做法的对应扩展）。
 * 门比较一律走本函数，不走已舍入到 2 位的 `cacheMissRatioOfJudgeablePct`：
 * 真值 10.0015% 对阈值 10.001 若拿报告值 10 比较会假绿。
 * `judgeableInputTokens === 0`（无可判定 turn）→ 0：不除零，且由调用方据此不触发门。
 */
function rawCacheMissRatioOfJudgeablePct(stat) {
  if (stat.judgeableInputTokens === 0) return 0;
  return (stat.cacheMissInputTokens / stat.judgeableInputTokens) * 100;
}

function printStats(stat, target) {
  console.log('会话 token / 步数统计');
  console.log('='.repeat(52));
  console.log(`目标: ${target}`);
  console.log(`聚合文件数: ${stat.files} 个 ${SESSION_FILE}`);
  console.log(`steps:            ${stat.steps}`);
  console.log(`inputTokens:      ${stat.inputTokens}   (issue 别名 freshIn)`);
  console.log(`cacheReadTokens:  ${stat.cacheReadTokens}   (issue 别名 cacheRead)`);
  console.log(`outputTokens:     ${stat.outputTokens}   (issue 别名 out)`);
  console.log(`effectiveIn:      ${stat.effectiveIn}   (= inputTokens + cacheReadTokens)`);
  console.log(`peakContext:      ${stat.peakContext}   (每步 input+cacheRead 的最大值)`);
  console.log(`cacheMissTurns:   ${stat.cacheMissTurns}   (非首 turn 中「turn 首步 cacheReadTokens === 0」的 turn 个数)`);
  console.log(`cacheMissInputTokens: ${stat.cacheMissInputTokens}   (这批 turn 的整个 turn inputTokens 合计)`);
  console.log(`cacheMissRatioPct:    ${stat.cacheMissRatioPct}   (= cacheMissInputTokens / inputTokens × 100，2 位小数；全量分母，向后兼容)`);
  console.log(`judgeableInputTokens: ${stat.judgeableInputTokens}   (参与失效判定的 turn 的 inputTokens 合计；排除每文件首 turn)`);
  console.log(`cacheMissRatioOfJudgeablePct: ${stat.cacheMissRatioOfJudgeablePct}   (= cacheMissInputTokens / judgeableInputTokens × 100，2 位小数；**门的判据**)`);
}

/**
 * 对比缓存失效三字段与期望值（story-096）。与 assertMetrics 分开，保证既有 6 字段断言一行不动。
 */
function assertCacheMiss(got, expect, label) {
  const keys = ['cacheMissTurns', 'cacheMissInputTokens', 'cacheMissRatioPct'];
  const diffs = [];
  for (const k of keys) {
    if (got[k] !== expect[k]) diffs.push(`${k}: got ${got[k]} != expect ${expect[k]}`);
  }
  if (diffs.length) throw new Error(`[${label}] 缓存失效断言失败: ${diffs.join('; ')}`);
  if (!Number.isInteger(got.cacheMissTurns) || got.cacheMissTurns < 0) {
    throw new Error(`[${label}] 类型失败: cacheMissTurns 必须是非负整数，实际 ${got.cacheMissTurns}`);
  }
  if (!Number.isInteger(got.cacheMissInputTokens) || got.cacheMissInputTokens < 0) {
    throw new Error(`[${label}] 类型失败: cacheMissInputTokens 必须是非负整数，实际 ${got.cacheMissInputTokens}`);
  }
  if (!Number.isFinite(got.cacheMissRatioPct) || got.cacheMissRatioPct < 0) {
    throw new Error(`[${label}] 边界失败: cacheMissRatioPct 必须是有限非负数（不得 NaN/Infinity），实际 ${got.cacheMissRatioPct}`);
  }
  if (got.inputTokens === 0 && got.cacheMissRatioPct !== 0) {
    throw new Error(`[${label}] 边界失败: inputTokens=0 时 cacheMissRatioPct 必须为 0，实际 ${got.cacheMissRatioPct}`);
  }
}

/** 对比一个 stat 的 6 个口径字段与期望值，不一致则抛差异。 */
function assertMetrics(got, expect, label) {
  const keys = ['steps', 'inputTokens', 'cacheReadTokens', 'outputTokens', 'effectiveIn', 'peakContext'];
  const diffs = [];
  for (const k of keys) {
    if (got[k] !== expect[k]) diffs.push(`${k}: got ${got[k]} != expect ${expect[k]}`);
  }
  if (diffs.length) throw new Error(`[${label}] 断言失败: ${diffs.join('; ')}`);
  if (got.effectiveIn !== got.inputTokens + got.cacheReadTokens) {
    throw new Error(`[${label}] 自洽失败: effectiveIn != inputTokens + cacheReadTokens`);
  }
  if (!(got.peakContext >= 0) || !Number.isInteger(got.steps) || got.steps < 0) {
    throw new Error(`[${label}] 类型/边界失败: peakContext>=0 或 steps 非负整数不成立`);
  }
}

/**
 * 解析 `--cache-miss-ratio` 的取值（story-097）。
 * 合法域 = **(0, 100]** 内的有限数字（整数或小数）。非法值**不静默回落默认值、不静默当 0**：
 * 返回 { ok:false, reason }，由调用方打印原因并 exit 1。
 *
 * 为什么拒绝 0（复核 M-4 / epic-033〈决策记录〉7）：判定是 `pct >= 阈值`，阈值 0 会让**任何非空会话**恒判红
 * （包括 `cacheMissTurns=0` 的完全健康会话），与用户想要的「零容忍」语义恰好相反。零容忍请用极小正值（如 0.01）。
 */
function parseRatioFlag(raw) {
  if (raw === undefined) {
    return { ok: false, reason: '--cache-miss-ratio 缺少取值（需 (0, 100] 内的数字，单位 %）' };
  }
  const s = String(raw).trim();
  if (s === '') {
    return { ok: false, reason: `--cache-miss-ratio 取值为空（需 (0, 100] 内的数字，单位 %），实际 "${raw}"` };
  }
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s)) {
    return { ok: false, reason: `--cache-miss-ratio 取值不是数字："${raw}"（需 (0, 100] 内的数字，单位 %）` };
  }
  const n = Number(s);
  if (!Number.isFinite(n)) {
    return { ok: false, reason: `--cache-miss-ratio 取值不是有限数字："${raw}"（需 (0, 100] 内的数字，单位 %）` };
  }
  // 0 单独判、且必须判在「负数」之前：`0` / `0.0` / `-0` 都归到这条语义化原因（M-4）。
  if (n === 0) {
    return {
      ok: false,
      reason:
        `--cache-miss-ratio 不得为 0：${raw}（合法域 (0, 100]，单位 %）。阈值必须大于 0：0 会让任何非空会话恒判红，` +
        `与零容忍语义相反；零容忍请用极小正值（如 0.01）`,
    };
  }
  if (n < 0) return { ok: false, reason: `--cache-miss-ratio 不得为负数：${raw}（合法域 (0, 100]，单位 %）` };
  if (n > 100) return { ok: false, reason: `--cache-miss-ratio 不得大于 100：${raw}（合法域 (0, 100]，单位 %）` };
  return { ok: true, value: n };
}

/**
 * 缓存失效比例阈值门（story-097 建、story-099 改判据）：按**可判定域**比例
 * `cacheMissRatioOfJudgeablePct >= thresholdPct` 判红（边界见文件头）。
 * `judgeableInputTokens === 0`（无可判定 turn）不触发门：不除零、不判红。
 * FAIL / PASS 行**同时打印两个比例**（可判定域 + 全量）与阈值，便于人判读「是哪种口径超的」。
 * 返回 { passed, line }；line 带固定前缀，供调用方原样打到 stderr。
 */
function evaluateCacheMissGate(stat, thresholdPct) {
  // 空会话（inputTokens=0）必然也没有可判定 turn；两者任一为 0 都不触发门。
  const emptySession = stat.judgeableInputTokens === 0;
  // AC13 / story-099 AC3：比较基于**未舍入**真值（不是已舍入到 2 位的报告值），避免阈值带 3 位小数时假绿 / 假红。
  const rawPct = rawCacheMissRatioOfJudgeablePct(stat);
  const failed = !emptySession && rawPct >= thresholdPct;
  const detail =
    `cacheMissRatioOfJudgeablePct=${stat.cacheMissRatioOfJudgeablePct} 阈值=${thresholdPct}% ` +
    `cacheMissRatioPct=${stat.cacheMissRatioPct}（全量分母，仅供参考，不决定门） ` +
    `cacheMissTurns=${stat.cacheMissTurns} cacheMissInputTokens=${stat.cacheMissInputTokens} ` +
    `judgeableInputTokens=${stat.judgeableInputTokens} inputTokens=${stat.inputTokens}` +
    (emptySession ? '（无可判定 turn judgeableInputTokens=0，不触发门）' : '');
  return failed
    ? { passed: false, line: `${GATE_FAIL_PREFIX} ${detail}` }
    : { passed: true, line: `${GATE_PASS_PREFIX} ${detail}` };
}

/**
 * self-test：纯离线确定性自证。
 * 运行时用 zlib.zstdCompressSync 合成最小 zstd fixture 到临时目录（结束清理），
 * 手算期望值断言 steps / inputTokens / cacheReadTokens / outputTokens / effectiveIn / peakContext，
 * 覆盖：多步累加、effectiveIn=input+cacheRead、peakContext=max(每步 input+cacheRead)、
 *       非 assistant/message 记录与「无 usage 的 assistant/message」被忽略、坏 JSONL 被识别。
 * 不依赖 ~/.dsh 真实会话、不联网。
 */
function selfTest() {
  if (typeof zlib.zstdCompressSync !== 'function') {
    console.error(`SELF-TEST FAIL: 需要 Node ≥ 22.15（缺少 zlib.zstdCompressSync），当前 ${process.version}`);
    return 1;
  }
  const tmp = mkdtempSync(join(tmpBase(), 'session-tokens-'));
  try {
    const ws = join(tmp, 'ws');
    const sub = join(ws, 'session-A');
    mkdirSync(sub, { recursive: true });

    const records = [
      { type: 'session', seq: 0 }, // 干扰：非 assistant/message
      { type: 'user/message', data: { message: 'hi' } }, // 干扰：非 assistant/message
      { type: 'assistant/message', data: { usage: { inputTokens: 100, cacheReadTokens: 900, outputTokens: 50 } } }, // 步1 eff=1000
      { type: 'assistant/message', data: { usage: { inputTokens: 200, cacheReadTokens: 1800, outputTokens: 70 } } }, // 步2 eff=2000(peak)
      { type: 'assistant/message', data: { message: 'no usage here' } }, // 干扰：assistant/message 但无 usage → 不计步
      { type: 'tool/result', data: {} }, // 干扰：非 assistant/message
      { type: 'assistant/message', data: { usage: { inputTokens: 50, cacheReadTokens: 250, outputTokens: 30 } } }, // 步3 eff=300
    ];
    // 尾部空行：验证空行被跳过
    const jsonl = records.map((r) => JSON.stringify(r)).join('\n') + '\n\n';
    const fixture = join(sub, SESSION_FILE);
    writeFileSync(fixture, zlib.zstdCompressSync(Buffer.from(jsonl, 'utf8')));

    // 手算期望：steps=3, input=350, cacheRead=2950, out=150, effectiveIn=3300, peak=2000
    const expect = { steps: 3, inputTokens: 350, cacheReadTokens: 2950, outputTokens: 150, effectiveIn: 3300, peakContext: 2000 };

    const gotFile = aggregatePath(fixture); // 单文件模式
    assertMetrics(gotFile, expect, 'file-mode');

    const gotDir = aggregatePath(ws); // 会话树目录模式（递归找到同一个 fixture）
    assertMetrics(gotDir, expect, 'dir-mode');

    // 坏 JSONL 必须被识别（不得静默吞掉）
    const badDir = join(tmp, 'bad');
    mkdirSync(badDir, { recursive: true });
    const badFile = join(badDir, SESSION_FILE);
    writeFileSync(badFile, zlib.zstdCompressSync(Buffer.from('{"type":"assistant/message"\n', 'utf8')));
    let threw = false;
    let msg = '';
    try {
      aggregatePath(badFile);
    } catch (e) {
      threw = true;
      msg = e.message;
    }
    if (!threw || !/JSON 解析失败/.test(msg)) throw new Error(`坏 JSONL 未被识别（应报「JSON 解析失败」）: ${msg || '(未抛错)'}`);

    // ── story-096 缓存失效 fixture：红 / 绿两组 + 逐文件首 turn 粒度 + 分母为 0 边界 ──
    /** 把一组记录压成 zstd 写进指定目录的 session.v4.jsonl.zstd（每个 dir 一个文件）。 */
    const writeSession = (dir, records) => {
      mkdirSync(dir, { recursive: true });
      const file = join(dir, SESSION_FILE);
      writeFileSync(file, zlib.zstdCompressSync(Buffer.from(records.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8')));
      return file;
    };
    const tStart = (n) => ({ type: 'turn/start', seq: n, data: { turn: n } });
    const tEnd = (n) => ({ type: 'turn/end', seq: n, data: { turn: n } });
    const step = (it, cr, ot) => ({ type: 'assistant/message', data: { usage: { inputTokens: it, cacheReadTokens: cr, outputTokens: ot } } });

    // 红 fixture：首 turn 冷启动 cr=0（应排除），turn2 / turn3 的 cr 归零（应各计 1 次失效）。
    const redDir = join(tmp, 'red');
    writeSession(redDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // 首 turn：cr=0 属冷启动 → 排除
      tStart(2), step(200, 0, 20), tEnd(2), // 失效 #1：in=200
      tStart(3), step(300, 0, 30), tEnd(3), // 失效 #2：in=300
      tStart(4), step(400, 1000, 40), tEnd(4), // 正常：cr>0
    ]);
    // 手算：steps=4, input=1000, cacheRead=1000, out=100, effectiveIn=2000, peak=max(100,200,300,1400)=1400
    //       cacheMissTurns=2, cacheMissInputTokens=200+300=500, cacheMissRatioPct=500/1000*100=50
    const gotRed = aggregatePath(redDir);
    assertMetrics(gotRed, { steps: 4, inputTokens: 1000, cacheReadTokens: 1000, outputTokens: 100, effectiveIn: 2000, peakContext: 1400 }, 'cache-miss-red-metrics');
    assertCacheMiss(gotRed, { cacheMissTurns: 2, cacheMissInputTokens: 500, cacheMissRatioPct: 50 }, 'cache-miss-red');

    // 绿 fixture：只有首 turn 的 cr=0，其余 turn 均 > 0 → 不误报。
    const greenDir = join(tmp, 'green');
    writeSession(greenDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // 首 turn：冷启动 → 排除
      tStart(2), step(200, 800, 20), tEnd(2),
      tStart(3), step(300, 1200, 30), tEnd(3),
    ]);
    // 手算：steps=3, input=600, cacheRead=2000, out=60, effectiveIn=2600, peak=max(100,1000,1500)=1500
    //       cacheMissTurns=0, cacheMissInputTokens=0, cacheMissRatioPct=0
    const gotGreen = aggregatePath(greenDir);
    assertMetrics(gotGreen, { steps: 3, inputTokens: 600, cacheReadTokens: 2000, outputTokens: 60, effectiveIn: 2600, peakContext: 1500 }, 'cache-miss-green-metrics');
    assertCacheMiss(gotGreen, { cacheMissTurns: 0, cacheMissInputTokens: 0, cacheMissRatioPct: 0 }, 'cache-miss-green');

    // 逐文件首 turn 粒度 fixture：两个子会话各自有冷启动首 turn，各排自己那一个。
    // 若错误地「只排整个 target 的首个 turn」，fileB 的 turn1 会被当成失效 → cacheMissTurns 变 2（本断言会 FAIL）。
    const multiDir = join(tmp, 'multi');
    writeSession(join(multiDir, 'session-A'), [
      tStart(1), step(100, 0, 10), tEnd(1), // fileA 首 turn → 排除
      tStart(2), step(100, 500, 10), tEnd(2), // cr>0 → 不算失效
    ]);
    writeSession(join(multiDir, 'session-B'), [
      tStart(1), step(100, 0, 10), tEnd(1), // fileB 首 turn → 同样排除（逐文件粒度）
      tStart(2), step(300, 0, 10), tEnd(2), // 失效 #1：in=300
    ]);
    // 手算（合计）：steps=4, input=600, cacheRead=500, out=40, effectiveIn=1100, peak=max(100,600,100,300)=600
    //       cacheMissTurns=1, cacheMissInputTokens=300, cacheMissRatioPct=300/600*100=50
    const gotMulti = aggregatePath(multiDir);
    assertMetrics(gotMulti, { steps: 4, inputTokens: 600, cacheReadTokens: 500, outputTokens: 40, effectiveIn: 1100, peakContext: 600 }, 'cache-miss-multifile-metrics');
    assertCacheMiss(gotMulti, { cacheMissTurns: 1, cacheMissInputTokens: 300, cacheMissRatioPct: 50 }, 'cache-miss-multifile');
    if (gotMulti.files !== 2) throw new Error(`[cache-miss-multifile] 聚合文件数应为 2，实际 ${gotMulti.files}`);

    // 分母为 0 的边界：非首 turn 失效但 inputTokens 合计为 0 → 比例为 0，且不得是 NaN / Infinity。
    const zeroDir = join(tmp, 'zero');
    writeSession(zeroDir, [
      tStart(1), step(0, 0, 0), tEnd(1),
      tStart(2), step(0, 0, 0), tEnd(2), // 失效 #1（in=0）
    ]);
    const gotZero = aggregatePath(zeroDir);
    if (gotZero.inputTokens !== 0) throw new Error(`[cache-miss-zero] 前置不成立: inputTokens 应为 0，实际 ${gotZero.inputTokens}`);
    assertCacheMiss(gotZero, { cacheMissTurns: 1, cacheMissInputTokens: 0, cacheMissRatioPct: 0 }, 'cache-miss-zero');
    if (/NaN|Infinity/.test(JSON.stringify(gotZero))) throw new Error('[cache-miss-zero] 输出含 NaN / Infinity');

    console.log(
      `  [self-test] cacheMiss 红 fixture: cacheMissTurns=${gotRed.cacheMissTurns} ` +
        `cacheMissInputTokens=${gotRed.cacheMissInputTokens} cacheMissRatioPct=${gotRed.cacheMissRatioPct} ✓`,
    );
    console.log(
      `  [self-test] cacheMiss 绿 fixture（仅首 turn 无缓存）: cacheMissTurns=${gotGreen.cacheMissTurns} ` +
        `cacheMissInputTokens=${gotGreen.cacheMissInputTokens} cacheMissRatioPct=${gotGreen.cacheMissRatioPct} ✓`,
    );
    console.log(
      `  [self-test] cacheMiss 逐文件首 turn 粒度（2 个子会话各排自己首 turn）: cacheMissTurns=${gotMulti.cacheMissTurns} ` +
        `cacheMissInputTokens=${gotMulti.cacheMissInputTokens} cacheMissRatioPct=${gotMulti.cacheMissRatioPct} ✓`,
    );
    console.log(
      `  [self-test] cacheMiss 分母为 0 边界（inputTokens=0）: cacheMissRatioPct=${gotZero.cacheMissRatioPct}（无 NaN/Infinity）✓`,
    );

    // ── AC10（复核 B-2）：多步 turn 锁死 C 口径，能区分 C 与 A（合计）/ B（任一步） ──
    // 正向：非首 turn 的**首步** cr=0、**后续步** cr>0 → 按 C 计入失效；按 A（合计 900≠0）不计；按 B 也计入。
    const cRedDir = join(tmp, 'c-red-multistep');
    writeSession(cRedDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // 首 turn → 排除
      tStart(2), step(200, 0, 20), step(200, 900, 20), tEnd(2), // 首步 cr=0、后续 cr=900 → C 计入，turn in=400
      tStart(3), step(300, 900, 30), tEnd(3), // 正常
    ]);
    // 手算：steps=4, input=100+400+300=800, cacheRead=0+900+900=1800, out=80, effectiveIn=2600
    //       peak=max(100, 200, 1100, 1200)=1200
    //       C: cacheMissTurns=1（turn2）, cacheMissInputTokens=400（**整个 turn** 合计，不是首步的 200）,
    //          cacheMissRatioPct=400/800*100=50
    //       A（合计）: turn2 合计 900≠0 → turns=0 → 本断言必 FAIL
    //       B（任一步）: turn2 有 cr=0 步 → turns=1 → 与 C 同结论
    const gotCRed = aggregatePath(cRedDir);
    assertMetrics(gotCRed, { steps: 4, inputTokens: 800, cacheReadTokens: 1800, outputTokens: 80, effectiveIn: 2600, peakContext: 1200 }, 'ac10-c-red-metrics');
    assertCacheMiss(gotCRed, { cacheMissTurns: 1, cacheMissInputTokens: 400, cacheMissRatioPct: 50 }, 'ac10-c-red');

    // 反向：非首 turn 的**首步** cr>0、**后续步** cr=0 → 按 C **不计**失效；按 B（任一步）会误计。
    const cRevDir = join(tmp, 'c-rev-multistep');
    writeSession(cRevDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // 首 turn → 排除
      tStart(2), step(200, 900, 20), step(200, 0, 20), tEnd(2), // 首步 cr=900>0、后续步 cr=0 → C **不计**
      tStart(3), step(300, 900, 30), tEnd(3),
    ]);
    // 手算：steps=4, input=100+200+200+300=800, cacheRead=0+900+0+900=1800, out=80, effectiveIn=2600
    //       peak=max(100,1100,200,1200)=1200
    //       C: cacheMissTurns=0 / 0 / 0；B（任一步）: turn2 有 cr=0 步 → turns=1 → 本断言必 FAIL
    const gotCRev = aggregatePath(cRevDir);
    assertMetrics(gotCRev, { steps: 4, inputTokens: 800, cacheReadTokens: 1800, outputTokens: 80, effectiveIn: 2600, peakContext: 1200 }, 'ac10-c-rev-metrics');
    assertCacheMiss(gotCRev, { cacheMissTurns: 0, cacheMissInputTokens: 0, cacheMissRatioPct: 0 }, 'ac10-c-rev');

    console.log(
      `  [self-test] AC10 多步 turn 锁 C 口径（首步 cr=0 / 后续 cr>0 → 计入，missIn=整个 turn 的 ${gotCRed.cacheMissInputTokens}）: ` +
        `cacheMissTurns=${gotCRed.cacheMissTurns} cacheMissRatioPct=${gotCRed.cacheMissRatioPct} ✓`,
    );
    console.log(
      `  [self-test] AC10 反向（首步 cr>0 / 后续 cr=0 → 按 C 不计，按 B 会误计）: cacheMissTurns=${gotCRev.cacheMissTurns} ✓`,
    );

    // ── AC11（复核 M-1）：首 turn 排除必须跳过「无 usage 的 turn」 ──
    // turn1 全部 assistant/message 都无 usage；turn2 才是首个带 usage 步的 turn 且其首步 cr=0。
    // 正确：turn2 是**首 turn** → 被排除 → cacheMissTurns=0。
    // 变异（硬编码 data.turn === 1）: 会误报 1 次 → 本断言必 FAIL。
    const m1Dir = join(tmp, 'ac11-turn1-no-usage');
    writeSession(m1Dir, [
      tStart(1), { type: 'assistant/message', data: { message: 'no usage' } }, tEnd(1), // 首 turn 无 usage
      tStart(2), step(900, 0, 90), tEnd(2), // 首个带 usage 步的 turn = 冷启动 → 排除
      tStart(3), step(100, 500, 10), tEnd(3),
    ]);
    // 手算：steps=2, input=1000, cacheRead=500, out=100, effectiveIn=1500, peak=max(900,600)=900
    //       C: cacheMissTurns=0 / 0 / 0
    const gotM1 = aggregatePath(m1Dir);
    assertMetrics(gotM1, { steps: 2, inputTokens: 1000, cacheReadTokens: 500, outputTokens: 100, effectiveIn: 1500, peakContext: 900 }, 'ac11-metrics');
    assertCacheMiss(gotM1, { cacheMissTurns: 0, cacheMissInputTokens: 0, cacheMissRatioPct: 0 }, 'ac11-first-turn-skip-no-usage');
    console.log(`  [self-test] AC11 首 turn 排除跳过「无 usage 的 turn」（turn2 才是冷启动）: cacheMissTurns=${gotM1.cacheMissTurns} ✓`);

    // ── AC12①（复核 M-2）：首个 turn/start 之前的 usage 自成一组 → 是本文件首 turn（排除） ──
    // pre(50, cr=0) + turn1(100, cr=0) + turn2(200, cr=0)。
    // 正确：pre 是首 turn → 排除；turn1 独立判定 → 失效 in=100；turn2 → 失效 in=200 → turns=2 / missIn=300。
    // 若 pre 与 turn1 被合并成同一「首 turn」组（旧行为）→ turns=1 / missIn=300（turn 数不同 → 本断言必 FAIL）。
    const preDir = join(tmp, 'ac12-before-first-turn');
    writeSession(preDir, [
      step(50, 0, 5), // 首个 turn/start 之前 → 自成一组，按记录顺序即「首 turn」
      tStart(1), step(100, 0, 10), tEnd(1), // 独立判定 → 失效 in=100
      tStart(2), step(200, 0, 20), tEnd(2), // 失效 in=200
    ]);
    // 手算：steps=3, input=350, cacheRead=0, out=35, effectiveIn=350, peak=max(50,100,200)=200
    //       C: cacheMissTurns=2, cacheMissInputTokens=300, cacheMissRatioPct=300/350*100=85.71
    const gotPre = aggregatePath(preDir);
    assertMetrics(gotPre, { steps: 3, inputTokens: 350, cacheReadTokens: 0, outputTokens: 35, effectiveIn: 350, peakContext: 200 }, 'ac12-pre-turn-metrics');
    assertCacheMiss(gotPre, { cacheMissTurns: 2, cacheMissInputTokens: 300, cacheMissRatioPct: 85.71 }, 'ac12-before-first-turn');
    console.log(
      `  [self-test] AC12① 首个 turn/start 之前的 usage 自成一组（作首 turn 排除，不掩盖 turn#1）: ` +
        `cacheMissTurns=${gotPre.cacheMissTurns} cacheMissInputTokens=${gotPre.cacheMissInputTokens} ✓`,
    );

    // ── AC12②（复核 M-2，Lead 裁决）：有 usage 但整个文件无 turn/start → 按单 turn 处理且**不排除** ──
    // 3 条 usage 全 cr=0 → 判出 100% 失效（旧行为「隐式首 turn」会判绿，吞掉真实失效）。
    const noTurnDir = join(tmp, 'ac12-no-turn-start');
    writeSession(noTurnDir, [
      step(1000, 0, 100),
      step(1000, 0, 100),
      step(1000, 0, 100),
    ]);
    // 手算：steps=3, input=3000, cacheRead=0, out=300, effectiveIn=3000, peak=1000
    //       C: cacheMissTurns=1（整个文件作为一个 turn）, cacheMissInputTokens=3000, cacheMissRatioPct=100
    const gotNoTurn = aggregatePath(noTurnDir);
    assertMetrics(gotNoTurn, { steps: 3, inputTokens: 3000, cacheReadTokens: 0, outputTokens: 300, effectiveIn: 3000, peakContext: 1000 }, 'ac12-no-turn-metrics');
    assertCacheMiss(gotNoTurn, { cacheMissTurns: 1, cacheMissInputTokens: 3000, cacheMissRatioPct: 100 }, 'ac12-no-turn-start');
    console.log(
      `  [self-test] AC12② 有 usage 但无 turn/start → 按单 turn 处理且不排除（100% 失效被判出）: ` +
        `cacheMissTurns=${gotNoTurn.cacheMissTurns} cacheMissRatioPct=${gotNoTurn.cacheMissRatioPct} ✓`,
    );

    // ── story-098 AC1（复核 N-1）：精度表述 = 「2 位小数精度」（number），不是「2 位小数字符串」 ──
    // 同一条用例同时覆盖**整数结果**（50）与**小数结果**（81.82）：两者都是 number，都必须被接受。
    // 若实现改成字符串化（如 toFixed(2) 产出 '50.00' / '81.82'），下面的 typeof 断言立刻 FAIL。
    const preciseDir = join(tmp, 'ac1-precision-form');
    writeSession(preciseDir, [
      tStart(1), step(100, 900, 10), tEnd(1), // 首 turn → 排除
      tStart(2), step(900, 0, 20), tEnd(2), // 失效：in=900
      tStart(3), step(100, 500, 30), tEnd(3), // 正常
    ]);
    // 手算：steps=3, input=100+900+100=1100, cacheRead=900+0+500=1400, out=60, effectiveIn=2500,
    //       peak=max(1000,900,600)=1000；cacheMissTurns=1, cacheMissInputTokens=900,
    //       cacheMissRatioPct=900/1100*100=81.8181… → 2 位小数精度 = 81.82（number）
    const gotPrecise = aggregatePath(preciseDir);
    assertMetrics(gotPrecise, { steps: 3, inputTokens: 1100, cacheReadTokens: 1400, outputTokens: 60, effectiveIn: 2500, peakContext: 1000 }, 'ac1-precision-metrics');
    assertCacheMiss(gotPrecise, { cacheMissTurns: 1, cacheMissInputTokens: 900, cacheMissRatioPct: 81.82 }, 'ac1-precision-decimal');
    // 整数结果（gotRed = 50%）与小数结果（gotPrecise = 81.82）都必须以 number 形态输出、都能被接受。
    for (const [label, stat, expect] of [['整数 50', gotRed, 50], ['小数 81.82', gotPrecise, 81.82]]) {
      const got = stat.cacheMissRatioPct;
      if (typeof got !== 'number') throw new Error(`[ac1-precision-form] ${label} 必须是 JSON number，实际 typeof=${typeof got}（${JSON.stringify(got)}）`);
      if (got !== expect) throw new Error(`[ac1-precision-form] ${label} 期望 ${expect}，实际 ${got}`);
      // JSON number 无法保留尾零：整数结果就是 50，不是 '50.00'；机读往返后仍是 number 且值不变。
      const roundTrip = JSON.parse(JSON.stringify(stat)).cacheMissRatioPct;
      if (roundTrip !== expect || typeof roundTrip !== 'number') throw new Error(`[ac1-precision-form] ${label} JSON 往返后失真: ${JSON.stringify(roundTrip)}`);
      if (String(got) === '50.00' || String(got) === '81.82 ' || got === '50.00') throw new Error(`[ac1-precision-form] ${label} 被字符串化（不得要求「2 位小数字符串」）: ${JSON.stringify(got)}`);
      // 数值必须落在 0.01 粒度上（「2 位小数精度」的真实约束），允许整数形态。
      if (Math.abs(got * 100 - Math.round(got * 100)) > 1e-9) throw new Error(`[ac1-precision-form] ${label} 未舍入到 0.01 粒度: ${got}`);
    }
    console.log(
      `  [self-test] AC1 精度表述「2 位小数精度」（number，非字符串）：整数结果 ${gotRed.cacheMissRatioPct}（typeof=${typeof gotRed.cacheMissRatioPct}）` +
        ` + 小数结果 ${gotPrecise.cacheMissRatioPct}（typeof=${typeof gotPrecise.cacheMissRatioPct}）均被接受，不要求 50.00 这类字符串 ✓`,
    );

    // ── story-098 AC2（复核 N-2）：turn/start 缺 data.turn（或非 number）→ 走 'anon#' + N 兜底键 ──
    // 三种畸形形态各一条：data 缺失 / data.turn 为字符串 / data.turn 为 null。
    // 兜底键按出现顺序递增（anon#1 / anon#2 / anon#3），**各自独立分组**，不得合并。
    const anonDir = join(tmp, 'ac2-anon-turn');
    writeSession(anonDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // turn#1 = 首 turn → 排除（冷启动）
      { type: 'turn/start', seq: 2 }, // 形态①：data 整个缺失 → anon#1
      step(200, 0, 20),
      { type: 'turn/start', seq: 3, data: { turn: '3' } }, // 形态②：data.turn 是字符串 → anon#2
      step(300, 0, 30),
      { type: 'turn/start', seq: 4, data: { turn: null } }, // 形态③：data.turn 是 null → anon#3
      step(400, 1000, 40),
    ]);
    // 手算：steps=4, input=100+200+300+400=1000, cacheRead=0+0+0+1000=1000, out=100,
    //       effectiveIn=2000, peak=max(100,200,300,1400)=1400
    // 分组（出现顺序）：turn#1 / anon#1 / anon#2 / anon#3 → 带 usage 的组 = 4 个；首 turn 排除 turn#1 →
    //       被判定的组 = 3 个（anon#1 / anon#2 / anon#3）
    // 失效：anon#1 首步 cr=0 → 计 1（in=200）；anon#2 首步 cr=0 → 计 1（in=300）；anon#3 首步 cr=1000 → 不计
    //       ⇒ cacheMissTurns=2, cacheMissInputTokens=200+300=500, cacheMissRatioPct=500/1000*100=50
    // 若把「所有缺 data.turn 的合并成一个 anon turn」（变异）→ 该组首步 cr=0、input=200+300+400=900，
    //       判出 cacheMissTurns=1 / cacheMissInputTokens=900 / 90% → 下面三条断言全 FAIL（fixture 有证伪力）。
    let anonStat;
    let anonThrew = null;
    try {
      anonStat = aggregatePath(anonDir);
    } catch (e) {
      anonThrew = e;
    }
    if (anonThrew) {
      throw new Error(`[ac2-anon-turn] 缺 data.turn 不得抛错（应走 anon#N 兜底分支），实际抛: ${anonThrew.message}`);
    }
    assertMetrics(anonStat, { steps: 4, inputTokens: 1000, cacheReadTokens: 1000, outputTokens: 100, effectiveIn: 2000, peakContext: 1400 }, 'ac2-anon-metrics');
    assertCacheMiss(anonStat, { cacheMissTurns: 2, cacheMissInputTokens: 500, cacheMissRatioPct: 50 }, 'ac2-anon-turn');
    // 多个 anon turn 不被合并的直接证据：3 个 anon 组里有 2 个被判失效、且第 3 组的 in=400 未计入失效 input。
    if (anonStat.cacheMissTurns !== 2) throw new Error(`[ac2-anon-turn] anon turn 分组数不对（合并了？）: cacheMissTurns=${anonStat.cacheMissTurns}（手算 2）`);
    if (anonStat.cacheMissInputTokens === 900) throw new Error('[ac2-anon-turn] 三个 anon turn 被合并成一组（missInput=900 = 200+300+400）');
    console.log(
      `  [self-test] AC2 anon#N 兜底（data.turn 缺失 / 字符串 / null 三种形态）：不抛错、4 组正常聚合、` +
        `cacheMissTurns=${anonStat.cacheMissTurns} cacheMissInputTokens=${anonStat.cacheMissInputTokens} ` +
        `cacheMissRatioPct=${anonStat.cacheMissRatioPct}（多个 anon turn 未合并）✓`,
    );

    // ── AC13（复核 M-3）：门比较用**未舍入**真值，阈值带 3 位小数不得失真 ──
    // 构造真值 10.0015%：total in=200000，失效 in=20003 → 20003/200000*100 = 10.0015。
    // 报告值（2 位小数）= 10；若拿报告值比较，10 >= 10.001 为假 → 假绿（旧行为 exit 0）。
    // 正确（方案 1）：未舍入 10.0015 >= 10.001 → 判红。
    const roundUpDir = join(tmp, 'ac13-round-up');
    writeSession(roundUpDir, [
      tStart(1), step(100000, 0, 10), tEnd(1), // 首 turn → 排除
      tStart(2), step(20003, 0, 10), tEnd(2), // 失效 in=20003
      tStart(3), step(79997, 500, 10), tEnd(3),
    ]);
    const gotRoundUp = aggregatePath(roundUpDir);
    if (gotRoundUp.inputTokens !== 200000 || gotRoundUp.cacheMissInputTokens !== 20003) {
      throw new Error(`[ac13-round-up] 前置不成立: input=${gotRoundUp.inputTokens} missIn=${gotRoundUp.cacheMissInputTokens}（应 200000 / 20003）`);
    }
    if (gotRoundUp.cacheMissRatioPct !== 10) {
      throw new Error(`[ac13-round-up] 前置不成立: 报告值应为 10（2 位小数），实际 ${gotRoundUp.cacheMissRatioPct}`);
    }
    const rawUp = rawCacheMissRatioPct(gotRoundUp);
    if (Math.abs(rawUp - 10.0015) > 1e-9) throw new Error(`[ac13-round-up] 未舍入真值应为 10.0015，实际 ${rawUp}`);
    // 阈值 10.001：真值 10.0015 >= 10.001 → FAIL（拿报告值 10 比较会假绿）。
    const gateUp = evaluateCacheMissGate(gotRoundUp, 10.001);
    if (gateUp.passed) throw new Error(`[ac13-round-up] 真值 ${rawUp}% 对阈值 10.001 应判红（假绿 = 用了舍入后的报告值），实际 ${gateUp.line}`);
    if (!gateUp.line.startsWith(GATE_FAIL_PREFIX)) throw new Error(`[ac13-round-up] 前缀错误: ${gateUp.line}`);
    // 反方向：真值 9.996%（报告值被抬成 10），对默认 10% 应判绿（拿报告值 10 >= 10 会假红）。
    // story-099：门改按可判定域判红后，本 fixture 的**首 turn 输入改为 0**、turn3 相应补足，
    // 使「全量分母」与「可判定域分母」都等于 250000 → 两条口径上的真值同为 9.996%、报告值同为 10，
    // 本用例断言「未舍入真值 vs 舍入报告值」的原意因此在新口径下**逐条不变**（只调 fixture 数据，不动任何断言）。
    const roundDownDir = join(tmp, 'ac13-round-down');
    writeSession(roundDownDir, [
      tStart(1), step(0, 0, 10), tEnd(1), // 首 turn → 排除（输入置 0，使可判定域 == 全量域）
      tStart(2), step(24990, 0, 10), tEnd(2), // 失效 in=24990
      tStart(3), step(225010, 500, 10), tEnd(3),
    ]);
    const gotRoundDown = aggregatePath(roundDownDir);
    if (gotRoundDown.inputTokens !== 250000 || gotRoundDown.cacheMissInputTokens !== 24990) {
      throw new Error(`[ac13-round-down] 前置不成立: input=${gotRoundDown.inputTokens} missIn=${gotRoundDown.cacheMissInputTokens}（应 250000 / 24990）`);
    }
    if (gotRoundDown.cacheMissRatioPct !== 10) {
      throw new Error(`[ac13-round-down] 前置不成立: 报告值应为 10，实际 ${gotRoundDown.cacheMissRatioPct}`);
    }
    const rawDown = rawCacheMissRatioPct(gotRoundDown);
    if (Math.abs(rawDown - 9.996) > 1e-9) throw new Error(`[ac13-round-down] 未舍入真值应为 9.996，实际 ${rawDown}`);
    const gateDown = evaluateCacheMissGate(gotRoundDown, DEFAULT_CACHE_MISS_RATIO_PCT);
    if (!gateDown.passed) throw new Error(`[ac13-round-down] 真值 ${rawDown}% 对默认 10% 应判绿（假红 = 用了舍入后的报告值），实际 ${gateDown.line}`);
    if (!gateDown.line.startsWith(GATE_PASS_PREFIX)) throw new Error(`[ac13-round-down] 前缀错误: ${gateDown.line}`);
    console.log(
      `  [self-test] AC13 门比较用未舍入真值：真值 ${rawUp}% 对阈值 10.001 → 判红；` +
        `真值 ${rawDown}%（报告值 10）对默认 10% → 判绿 ✓`,
    );

    // ── AC14（判据 3 鲁棒性）：编号重复 / 回退必须抛错；不连续 / 不从 1 起必须正常工作 ──
    const assertThrowsTurn = (dirName, records, wantPattern, label) => {
      const d = join(tmp, dirName);
      writeSession(d, records);
      let err = null;
      try {
        aggregatePath(d);
      } catch (e) {
        err = e;
      }
      if (!err) throw new Error(`[${label}] 应抛错但正常返回（静默合并 = 无声错误）`);
      if (!wantPattern.test(err.message)) throw new Error(`[${label}] 错误原因不匹配 ${wantPattern}: ${err.message}`);
      // 必须含「文件:行号」，便于定位
      if (!/:第 \d+ 行/.test(err.message)) throw new Error(`[${label}] 错误缺少「文件:行号」: ${err.message}`);
      return err;
    };
    // 重复（1,2,2）→ 必须抛错（不得 Map 静默合并成同一 turn）
    const errDup = assertThrowsTurn(
      'ac14-dup',
      [tStart(1), step(100, 0, 10), tEnd(1), tStart(2), step(200, 0, 20), tEnd(2), tStart(2), step(300, 0, 30), tEnd(2)],
      /turn 编号重复/,
      'ac14-dup',
    );
    // 回退（1,2,1）→ 必须抛错
    const errBack = assertThrowsTurn(
      'ac14-back',
      [tStart(1), step(100, 0, 10), tEnd(1), tStart(2), step(200, 0, 20), tEnd(2), tStart(1), step(300, 0, 30), tEnd(1)],
      /turn 编号回退/,
      'ac14-back',
    );
    // 不连续（1,2,4）→ 正常工作，不依赖编号单调连续
    const nonMonoDir = join(tmp, 'ac14-nonmono');
    writeSession(nonMonoDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // 首 turn → 排除
      tStart(2), step(200, 0, 20), tEnd(2), // 失效 in=200
      tStart(4), step(300, 500, 30), tEnd(4), // 正常
    ]);
    // 手算：steps=3, input=600, cacheRead=500, out=60, effectiveIn=1100, peak=max(100,200,800)=800
    //       C: cacheMissTurns=1, cacheMissInputTokens=200, cacheMissRatioPct=200/600*100=33.33
    const gotNonMono = aggregatePath(nonMonoDir);
    assertMetrics(gotNonMono, { steps: 3, inputTokens: 600, cacheReadTokens: 500, outputTokens: 60, effectiveIn: 1100, peakContext: 800 }, 'ac14-nonmono-metrics');
    assertCacheMiss(gotNonMono, { cacheMissTurns: 1, cacheMissInputTokens: 200, cacheMissRatioPct: 33.33 }, 'ac14-nonmono');
    // 不从 1 起（5,6）→ 正常工作，不依赖编号从 1 起
    const notOneDir = join(tmp, 'ac14-notone');
    writeSession(notOneDir, [
      tStart(5), step(100, 0, 10), tEnd(5), // 首 turn（按出现顺序）→ 排除
      tStart(6), step(200, 0, 20), tEnd(6), // 失效 in=200
    ]);
    // 手算：steps=2, input=300, cacheRead=0, out=30, effectiveIn=300, peak=max(100,200)=200
    //       C: cacheMissTurns=1, cacheMissInputTokens=200, cacheMissRatioPct=200/300*100=66.67
    const gotNotOne = aggregatePath(notOneDir);
    assertMetrics(gotNotOne, { steps: 2, inputTokens: 300, cacheReadTokens: 0, outputTokens: 30, effectiveIn: 300, peakContext: 200 }, 'ac14-notone-metrics');
    assertCacheMiss(gotNotOne, { cacheMissTurns: 1, cacheMissInputTokens: 200, cacheMissRatioPct: 66.67 }, 'ac14-notone');
    console.log(`  [self-test] AC14 编号重复（1,2,2）→ 抛错: ${errDup.message.split('；')[0]} ✓`);
    console.log(`  [self-test] AC14 编号回退（1,2,1）→ 抛错: ${errBack.message.split('；')[0]} ✓`);
    console.log(
      `  [self-test] AC14 编号不连续（1,2,4）→ 正常工作: cacheMissTurns=${gotNonMono.cacheMissTurns} ` +
        `cacheMissRatioPct=${gotNonMono.cacheMissRatioPct} ✓`,
    );
    console.log(
      `  [self-test] AC14 编号不从 1 起（5,6）→ 正常工作: cacheMissTurns=${gotNotOne.cacheMissTurns} ` +
        `cacheMissRatioPct=${gotNotOne.cacheMissRatioPct} ✓`,
    );

    // ── story-097 缓存失效比例阈值门：红 / 绿 / 边界 / 空会话 / flag 非法值 ──
    if (DEFAULT_CACHE_MISS_RATIO_PCT !== 10) {
      throw new Error(`[gate] 默认阈值必须为 10（%），实际 ${DEFAULT_CACHE_MISS_RATIO_PCT}`);
    }
    const assertGate = (stat, threshold, wantPassed, label) => {
      const g = evaluateCacheMissGate(stat, threshold);
      if (g.passed !== wantPassed) {
        throw new Error(`[${label}] 门判定错误: 期望 ${wantPassed ? 'PASS' : 'FAIL'}，实际 ${g.line}`);
      }
      const prefix = wantPassed ? GATE_PASS_PREFIX : GATE_FAIL_PREFIX;
      if (!g.line.startsWith(prefix)) throw new Error(`[${label}] 前缀错误: 期望以 "${prefix}" 开头，实际 "${g.line}"`);
      if (!wantPassed && /Infinity|NaN/.test(g.line)) throw new Error(`[${label}] FAIL 行含 NaN/Infinity: ${g.line}`);
      return g;
    };

    // ① 超阈值 → 判红（red fixture 比例 50% >= 默认 10%）
    const gateRed = assertGate(gotRed, DEFAULT_CACHE_MISS_RATIO_PCT, false, 'gate-over-threshold');

    // ② 未超阈值（含「只有首 turn 无缓存」的绿 fixture 比例 0%）→ 判绿
    const gateGreen = assertGate(gotGreen, DEFAULT_CACHE_MISS_RATIO_PCT, true, 'gate-under-threshold');

    // ③ 边界值：构造 cacheMissRatioPct 恰好 === 10.00（total in=1000，失效 in=100）
    //    turn1（首 turn，排除）in=0 cr=0；turn2 in=100 cr=0（失效）；turn3 in=900 cr=500（正常）
    //    story-099：首 turn 输入置 0 → 可判定域 == 全量域（都是 1000），故两种口径下比例同为 10%，
    //    本组边界断言（== 阈值判红 / 抬到 10.01 转绿 / 5% 判红）在新口径下语义不变。
    const edgeDir = join(tmp, 'edge');
    writeSession(edgeDir, [
      tStart(1), step(0, 0, 10), tEnd(1), // 首 turn → 排除（输入置 0，使可判定域 == 全量域）
      tStart(2), step(100, 0, 10), tEnd(2), // 失效：in=100
      tStart(3), step(900, 500, 10), tEnd(3), // 正常
    ]);
    const gotEdge = aggregatePath(edgeDir);
    if (gotEdge.cacheMissRatioPct !== 10) {
      throw new Error(`[gate-boundary] 前置不成立: 构造值应为 10，实际 ${gotEdge.cacheMissRatioPct}`);
    }
    // AC4 既定选择 = `>=` 判红：恰好等于阈值 → FAIL。
    const gateEdge = assertGate(gotEdge, DEFAULT_CACHE_MISS_RATIO_PCT, false, 'gate-boundary-eq');
    // 同一 fixture 阈值提到 10.01 → 立刻转绿，证明边界不是恒红。
    assertGate(gotEdge, 10.01, true, 'gate-boundary-just-above');

    // ④ 空会话（inputTokens === 0）→ 不触发门（即使阈值设 0 也不判红）
    const gateZero = assertGate(gotZero, DEFAULT_CACHE_MISS_RATIO_PCT, true, 'gate-empty-session');
    assertGate(gotZero, 0, true, 'gate-empty-session-threshold-0');

    // ⑤ flag 取值解析：合法值生效、非法值不静默回落（AC5）
    const okRatio = parseRatioFlag('1');
    if (!okRatio.ok || okRatio.value !== 1) throw new Error(`[gate-flag] 合法值 1 未被接受: ${JSON.stringify(okRatio)}`);
    const okRatioDecimal = parseRatioFlag('2.5');
    if (!okRatioDecimal.ok || okRatioDecimal.value !== 2.5) throw new Error(`[gate-flag] 合法值 2.5 未被接受: ${JSON.stringify(okRatioDecimal)}`);
    for (const bad of ['abc', '-1', '101', '', undefined, '1e3', 'NaN', 'Infinity']) {
      const r = parseRatioFlag(bad);
      if (r.ok) throw new Error(`[gate-flag] 非法值 ${JSON.stringify(bad)} 被静默接受为 ${r.value}（不得回落默认值/当 0）`);
      if (typeof r.reason !== 'string' || r.reason.length === 0) throw new Error(`[gate-flag] 非法值 ${JSON.stringify(bad)} 缺少人类可读原因`);
    }

    // ⑥ flag 覆盖真的生效：同一 fixture 更严阈值 → 红，更松阈值 → 绿
    assertGate(gotGreen, 1, true, 'gate-flag-strict-on-green-0pct'); // 绿 fixture 比例 0%，1% 仍绿
    assertGate(gotEdge, 5, false, 'gate-flag-strict-on-edge'); // 边界 fixture 10% 对 5% 阈值 → 红
    assertGate(gotRed, 100, true, 'gate-flag-loose-on-red'); // 红 fixture 50% 对 100% 阈值 → 绿

    // ⑦ 阈值 0 必须被拒（AC6 / 复核 M-4，用户拍板：合法域 (0, 100]）
    //    原实现 `pct >= 0` 恒真 → 健康会话也判红，与「零容忍」语义相反；现要求 parse 阶段就 exit 1。
    for (const zeroForm of ['0', '0.0', '-0', '00']) {
      const r0 = parseRatioFlag(zeroForm);
      if (r0.ok) {
        throw new Error(`[gate-flag-zero] 阈值 ${JSON.stringify(zeroForm)} 被接受为 ${r0.value}（必须拒绝：合法域 (0, 100]）`);
      }
      if (typeof r0.reason !== 'string' || r0.reason.length === 0) {
        throw new Error(`[gate-flag-zero] 阈值 ${JSON.stringify(zeroForm)} 缺少人类可读原因`);
      }
      if (!/不得为 0|必须大于 0/.test(r0.reason)) {
        throw new Error(`[gate-flag-zero] 阈值 ${JSON.stringify(zeroForm)} 原因语义不对（应说明「必须大于 0」）: ${r0.reason}`);
      }
      // 不得产生门判结果：解析结果只允许 { ok, reason }，不得带 line / passed（否则等于「判红」）
      if ('line' in r0 || 'passed' in r0) {
        throw new Error(`[gate-flag-zero] 阈值 ${JSON.stringify(zeroForm)} 的拒绝结果带了门判字段（不得判红充当结果）: ${JSON.stringify(r0)}`);
      }
    }
    // 合法域下界：极小正值可用（零容忍的正确写法）
    for (const okForm of ['0.01', '0.0001', '1', '100']) {
      const rOk = parseRatioFlag(okForm);
      if (!rOk.ok) throw new Error(`[gate-flag-zero] 合法域内的 ${JSON.stringify(okForm)} 被拒: ${rOk.reason}`);
      if (!(rOk.value > 0)) throw new Error(`[gate-flag-zero] 合法值 ${JSON.stringify(okForm)} 解析结果非正: ${rOk.value}`);
    }
    // 上界 100 是闭区间：100 合法、100.0001 非法
    if (parseRatioFlag('100').value !== 100) throw new Error('[gate-flag-zero] 上界 100 应合法（闭区间）');
    if (parseRatioFlag('100.0001').ok) throw new Error('[gate-flag-zero] 100.0001 应非法（上界闭于 100）');

    // ⑧ 端到端精度边界（AC2 / AC13 + AC5）：flag 解析 → 门判定全链路，暴露 10.0015% vs 10.001%
    //    fixture = ac13-round-up（真值 10.0015%，报告值 10）。阈值 10.001 经 parseRatioFlag 合法，
    //    门必须判红；若拿舍入后的报告值 10 比较 → 10 >= 10.001 为假 → 假绿（本断言必 FAIL）。
    const parsedPrecise = parseRatioFlag('10.001');
    if (!parsedPrecise.ok) throw new Error(`[gate-precision-e2e] 阈值 10.001 应合法（(0, 100] 内带小数），实际被拒: ${parsedPrecise.reason}`);
    const gatePrecise = evaluateCacheMissGate(gotRoundUp, parsedPrecise.value);
    if (gatePrecise.passed) {
      throw new Error(
        `[gate-precision-e2e] 真值 10.0015% 对阈值 10.001 应判红（假绿 = 比较用了舍入后的报告值 10），实际 ${gatePrecise.line}`,
      );
    }
    if (!gatePrecise.line.startsWith(GATE_FAIL_PREFIX)) {
      throw new Error(`[gate-precision-e2e] 前缀错误: ${gatePrecise.line}`);
    }

    console.log(
      `  [self-test] gate 超阈值判红: ${gateRed.line} ✓`,
    );
    console.log(
      `  [self-test] gate 未超阈值判绿（仅首 turn 无缓存）: ${gateGreen.line} ✓`,
    );
    console.log(
      `  [self-test] gate 边界 cacheMissRatioPct==阈值（取 >= 判红）: ${gateEdge.line} ✓`,
    );
    console.log(
      `  [self-test] gate 空会话 inputTokens=0 不触发门: ${gateZero.line} ✓`,
    );
    console.log(
      `  [self-test] gate flag 解析：合法 1 / 2.5 生效，非法 abc / -1 / 101 / 空 / 1e3 / NaN / Infinity 均报错不静默 ✓`,
    );
    console.log(
      `  [self-test] gate 阈值 0 被拒（合法域 (0, 100]）：0 / 0.0 / -0 / 00 均报「必须大于 0」且不产生门判；` +
        `0.01 / 1 / 100 合法、100.0001 非法 ✓`,
    );
    console.log(
      `  [self-test] gate 精度端到端（flag 10.001 × 真值 10.0015%，报告值 10）→ 判红不假绿: ${gatePrecise.line} ✓`,
    );

    // ── story-099：可判定域双指标 + 门改按可判定域判红 + 「字段缺失 ≡ 0」fixture ──
    /** 断言可判定域双字段（story-099 追加；与 assertCacheMiss 分开，保证既有断言一行不动）。 */
    const assertJudgeable = (got, expect, label) => {
      for (const k of ['judgeableInputTokens', 'cacheMissRatioOfJudgeablePct']) {
        if (got[k] !== expect[k]) throw new Error(`[${label}] 可判定域断言失败: ${k}: got ${got[k]} != expect ${expect[k]}`);
      }
      if (!Number.isInteger(got.judgeableInputTokens) || got.judgeableInputTokens < 0) {
        throw new Error(`[${label}] 类型失败: judgeableInputTokens 必须是非负整数，实际 ${got.judgeableInputTokens}`);
      }
      if (typeof got.cacheMissRatioOfJudgeablePct !== 'number') {
        throw new Error(`[${label}] 类型失败: cacheMissRatioOfJudgeablePct 必须是 number（不得 toFixed 成字符串），实际 ${typeof got.cacheMissRatioOfJudgeablePct}`);
      }
      if (!Number.isFinite(got.cacheMissRatioOfJudgeablePct) || got.cacheMissRatioOfJudgeablePct < 0) {
        throw new Error(`[${label}] 边界失败: cacheMissRatioOfJudgeablePct 必须是有限非负数，实际 ${got.cacheMissRatioOfJudgeablePct}`);
      }
      if (got.judgeableInputTokens === 0 && got.cacheMissRatioOfJudgeablePct !== 0) {
        throw new Error(`[${label}] 边界失败: judgeableInputTokens=0 时比例必须为 0，实际 ${got.cacheMissRatioOfJudgeablePct}`);
      }
    };

    // AC1：judgeableInputTokens = 可判定 turn 的 input 合计（turn1 首 turn 被排除，只算 turn2 的 500，不是 1500）。
    const judgeableDir = join(tmp, 'ac1-judgeable');
    writeSession(judgeableDir, [
      tStart(1), step(1000, 0, 10), tEnd(1), // 首 turn（in=1000）→ 排除，不计入可判定域
      tStart(2), step(500, 900, 20), tEnd(2), // 可判定 turn（in=500）
    ]);
    const gotJudgeable = aggregatePath(judgeableDir);
    assertMetrics(gotJudgeable, { steps: 2, inputTokens: 1500, cacheReadTokens: 900, outputTokens: 30, effectiveIn: 2400, peakContext: 1400 }, 'ac1-judgeable-metrics');
    assertCacheMiss(gotJudgeable, { cacheMissTurns: 0, cacheMissInputTokens: 0, cacheMissRatioPct: 0 }, 'ac1-judgeable-cachemiss');
    assertJudgeable(gotJudgeable, { judgeableInputTokens: 500, cacheMissRatioOfJudgeablePct: 0 }, 'ac1-judgeable');
    if (gotJudgeable.judgeableInputTokens === gotJudgeable.inputTokens) {
      throw new Error('[ac1-judgeable] judgeableInputTokens 不得等于全量 inputTokens（首 turn 必须被排除）');
    }

    // AC2：cacheMissRatioOfJudgeablePct = cacheMissInputTokens / judgeableInputTokens × 100
    //      missIn=50 / judgeable=400 → 12.5（number，2 位小数精度，非字符串）。
    const ratio125Dir = join(tmp, 'ac2-ratio-12-5');
    writeSession(ratio125Dir, [
      tStart(1), step(1000, 0, 10), tEnd(1), // 首 turn → 排除
      tStart(2), step(50, 0, 20), tEnd(2), // 失效 in=50
      tStart(3), step(350, 500, 30), tEnd(3), // 正常 in=350
    ]);
    const gotRatio125 = aggregatePath(ratio125Dir);
    assertCacheMiss(gotRatio125, { cacheMissTurns: 1, cacheMissInputTokens: 50, cacheMissRatioPct: 3.57 }, 'ac2-ratio-cachemiss');
    assertJudgeable(gotRatio125, { judgeableInputTokens: 400, cacheMissRatioOfJudgeablePct: 12.5 }, 'ac2-ratio');
    if (typeof gotRatio125.cacheMissRatioOfJudgeablePct !== 'number') throw new Error('[ac2-ratio] 比例必须是 number 而非字符串');
    const rawJ125 = rawCacheMissRatioOfJudgeablePct(gotRatio125);
    if (Math.abs(rawJ125 - 12.5) > 1e-9) throw new Error(`[ac2-ratio] 未舍入真值应为 12.5，实际 ${rawJ125}`);
    // story-100 / 复核 N-R3-1：**「门用哪个分母」的第二捕手**。本 fixture 天然是「全量 3.57% < 10%、
    // 可判定域 12.5% > 10%」的形态，只差一次调门：门若退回全量分母（rawCacheMissRatioPct）→ 判 PASS（假绿）。
    // 与 ac3-mix 一起构成双捕手，避免该语义差异只有单点保护。
    assertGate(gotRatio125, DEFAULT_CACHE_MISS_RATIO_PCT, false, 'ac2-ratio-gate');

    // AC2 边界：judgeableInputTokens === 0（单文件只有一个带 usage 的 turn，被首 turn 排除）→ 比例 0 且**不触发门**。
    const noJudgeDir = join(tmp, 'ac2-no-judgeable');
    writeSession(noJudgeDir, [tStart(1), step(500, 0, 10), tEnd(1)]);
    const gotNoJudge = aggregatePath(noJudgeDir);
    assertJudgeable(gotNoJudge, { judgeableInputTokens: 0, cacheMissRatioOfJudgeablePct: 0 }, 'ac2-no-judgeable');
    if (gotNoJudge.inputTokens !== 500) throw new Error(`[ac2-no-judgeable] 前置不成立: 全量 input 应为 500，实际 ${gotNoJudge.inputTokens}`);
    // 极小阈值也不得判红（分母为 0 不除零、不判红）。
    for (const t of [DEFAULT_CACHE_MISS_RATIO_PCT, 0.01]) {
      const g = evaluateCacheMissGate(gotNoJudge, t);
      if (!g.passed) throw new Error(`[ac2-no-judgeable] judgeableInputTokens=0 不应触发门（阈值 ${t}），实际 ${g.line}`);
    }

    // AC3：门按可判定域判红 —— 三种形态（全量<10 但可判定>10 / 两者都<10 / 两者都>10）。
    // ① 全量 < 10% 但可判定域 > 10%（N-R2-3 的形态：旧口径判 PASS，新口径必须判 FAIL）。
    const mixDir = join(tmp, 'ac3-mix');
    writeSession(mixDir, [
      tStart(1), step(9000, 0, 10), tEnd(1), // 首 turn（in=9000）→ 排除（正是「分母稀释」的来源）
      tStart(2), step(200, 0, 20), tEnd(2), // 失效 in=200
      tStart(3), step(800, 500, 30), tEnd(3), // 正常 in=800
    ]);
    const gotMix = aggregatePath(mixDir);
    // 手算：全量 in=10000 / missIn=200 → cacheMissRatioPct=2；可判定域 in=1000 → 20。
    assertCacheMiss(gotMix, { cacheMissTurns: 1, cacheMissInputTokens: 200, cacheMissRatioPct: 2 }, 'ac3-mix-cachemiss');
    assertJudgeable(gotMix, { judgeableInputTokens: 1000, cacheMissRatioOfJudgeablePct: 20 }, 'ac3-mix');
    const gateMix = evaluateCacheMissGate(gotMix, DEFAULT_CACHE_MISS_RATIO_PCT);
    if (gateMix.passed) {
      throw new Error(`[ac3-mix] 全量 2% < 10% 但可判定域 20% > 10% 必须判红（旧口径会判 PASS），实际 ${gateMix.line}`);
    }
    if (!gateMix.line.startsWith(GATE_FAIL_PREFIX)) throw new Error(`[ac3-mix] 前缀错误: ${gateMix.line}`);
    // FAIL 行必须同时打印两个比例与阈值（便于人判读「是哪种口径超的」）。
    for (const needle of ['cacheMissRatioPct=2', 'cacheMissRatioOfJudgeablePct=20', `阈值=${DEFAULT_CACHE_MISS_RATIO_PCT}%`]) {
      if (!gateMix.line.includes(needle)) throw new Error(`[ac3-mix] FAIL 行缺少 "${needle}"：${gateMix.line}`);
    }

    // ② 两者都 < 10% → PASS。
    const bothLowDir = join(tmp, 'ac3-both-low');
    writeSession(bothLowDir, [
      tStart(1), step(9000, 0, 10), tEnd(1),
      tStart(2), step(10, 0, 20), tEnd(2), // 失效 in=10
      tStart(3), step(990, 500, 30), tEnd(3),
    ]);
    const gotBothLow = aggregatePath(bothLowDir);
    // 手算：全量 in=10000 / missIn=10 → 0.1%；可判定域 in=1000 → 1%。
    assertCacheMiss(gotBothLow, { cacheMissTurns: 1, cacheMissInputTokens: 10, cacheMissRatioPct: 0.1 }, 'ac3-both-low-cachemiss');
    assertJudgeable(gotBothLow, { judgeableInputTokens: 1000, cacheMissRatioOfJudgeablePct: 1 }, 'ac3-both-low');
    const gateBothLow = evaluateCacheMissGate(gotBothLow, DEFAULT_CACHE_MISS_RATIO_PCT);
    if (!gateBothLow.passed) throw new Error(`[ac3-both-low] 两者都 < 10% 应判绿，实际 ${gateBothLow.line}`);
    if (!gateBothLow.line.startsWith(GATE_PASS_PREFIX)) throw new Error(`[ac3-both-low] 前缀错误: ${gateBothLow.line}`);

    // ③ 两者都 > 10% → FAIL。
    const bothHighDir = join(tmp, 'ac3-both-high');
    writeSession(bothHighDir, [
      tStart(1), step(100, 0, 10), tEnd(1),
      tStart(2), step(500, 0, 20), tEnd(2), // 失效 in=500
      tStart(3), step(500, 100, 30), tEnd(3),
    ]);
    const gotBothHigh = aggregatePath(bothHighDir);
    // 手算：全量 in=1100 / missIn=500 → 45.45%；可判定域 in=1000 → 50%。
    assertCacheMiss(gotBothHigh, { cacheMissTurns: 1, cacheMissInputTokens: 500, cacheMissRatioPct: 45.45 }, 'ac3-both-high-cachemiss');
    assertJudgeable(gotBothHigh, { judgeableInputTokens: 1000, cacheMissRatioOfJudgeablePct: 50 }, 'ac3-both-high');
    const gateBothHigh = evaluateCacheMissGate(gotBothHigh, DEFAULT_CACHE_MISS_RATIO_PCT);
    if (gateBothHigh.passed) throw new Error(`[ac3-both-high] 两者都 > 10% 应判红，实际 ${gateBothHigh.line}`);

    // AC3 精度端到端：可判定域真值 10.0015% 对阈值 10.001 → 判红（拿报告值 10 比较会假绿）。
    const judgeablePreciseDir = join(tmp, 'ac3-judgeable-precise');
    writeSession(judgeablePreciseDir, [
      tStart(1), step(0, 0, 10), tEnd(1), // 首 turn 输入置 0 → 可判定域 == 全量域
      tStart(2), step(20003, 0, 10), tEnd(2), // 失效 in=20003
      tStart(3), step(179997, 500, 10), tEnd(3),
    ]);
    const gotJudgeablePrecise = aggregatePath(judgeablePreciseDir);
    if (gotJudgeablePrecise.judgeableInputTokens !== 200000 || gotJudgeablePrecise.cacheMissInputTokens !== 20003) {
      throw new Error(
        `[ac3-judgeable-precise] 前置不成立: judgeable=${gotJudgeablePrecise.judgeableInputTokens} missIn=${gotJudgeablePrecise.cacheMissInputTokens}（应 200000 / 20003）`,
      );
    }
    if (gotJudgeablePrecise.cacheMissRatioOfJudgeablePct !== 10) {
      throw new Error(`[ac3-judgeable-precise] 报告值应为 10（2 位小数），实际 ${gotJudgeablePrecise.cacheMissRatioOfJudgeablePct}`);
    }
    const rawJPrecise = rawCacheMissRatioOfJudgeablePct(gotJudgeablePrecise);
    if (Math.abs(rawJPrecise - 10.0015) > 1e-9) throw new Error(`[ac3-judgeable-precise] 未舍入真值应为 10.0015，实际 ${rawJPrecise}`);
    const parsedJudgeablePrecise = parseRatioFlag('10.001');
    if (!parsedJudgeablePrecise.ok) throw new Error(`[ac3-judgeable-precise] 阈值 10.001 应合法，实际被拒: ${parsedJudgeablePrecise.reason}`);
    const gateJudgeablePrecise = evaluateCacheMissGate(gotJudgeablePrecise, parsedJudgeablePrecise.value);
    if (gateJudgeablePrecise.passed) {
      throw new Error(`[ac3-judgeable-precise] 可判定域真值 10.0015% 对阈值 10.001 应判红（假绿 = 用了舍入后的报告值），实际 ${gateJudgeablePrecise.line}`);
    }

    // AC4：cacheMissRatioPct（全量分母）语义与数值不变 —— 上面每个 fixture 的 assertCacheMiss 已逐条锁定其数值；
    //      此处再显式锁定「同一 fixture 上全量口径 == 手算值，且与可判定域口径是两个不同字段」。
    if (gotMix.cacheMissRatioPct !== 2) throw new Error(`[ac4-compat] 全量口径在 mix fixture 上应恒为 2，实际 ${gotMix.cacheMissRatioPct}`);
    if (gotMix.cacheMissRatioPct === gotMix.cacheMissRatioOfJudgeablePct) {
      throw new Error('[ac4-compat] 两个口径在本 fixture 上不应相等（相等说明门没真改口径或字段被合并）');
    }
    // 字段清单：既有 6 字段 + 096/097 的 cacheMissTurns/cacheMissInputTokens/cacheMissRatioPct + 099 的 2 个新字段 + files。
    const wantKeys = [
      'steps', 'inputTokens', 'cacheReadTokens', 'outputTokens', 'effectiveIn', 'peakContext',
      'cacheMissTurns', 'cacheMissInputTokens', 'cacheMissRatioPct',
      'judgeableInputTokens', 'cacheMissRatioOfJudgeablePct', 'files',
    ];
    const gotKeys = Object.keys(gotMix);
    for (const k of wantKeys) if (!gotKeys.includes(k)) throw new Error(`[ac4-compat] --json 缺少字段 ${k}（实际 ${gotKeys.join(',')}）`);

    // AC6：非首 turn 的**首步 usage 无 `cacheReadTokens` 键** → 必须判 cr=0 并计入失效。
    //      字面量里**确实没有**该键（不是写了 0），用裸 usage 对象构造（step() 恒带该键，故此处不用它）。
    const missingFieldStep = { type: 'assistant/message', data: { usage: { inputTokens: 300, outputTokens: 30 } } };
    if ('cacheReadTokens' in missingFieldStep.data.usage) {
      throw new Error('[ac6-missing-field] fixture 构造错误: usage 里不应存在 cacheReadTokens 键');
    }
    const missingDir = join(tmp, 'ac6-missing-field');
    writeSession(missingDir, [
      tStart(1), step(100, 0, 10), tEnd(1), // 首 turn → 排除
      tStart(2), missingFieldStep, tEnd(2), // 首步缺 cacheReadTokens 键 → cr=0 → 失效 in=300
      tStart(3), step(700, 500, 30), tEnd(3), // 正常
    ]);
    const gotMissing = aggregatePath(missingDir);
    // 手算：steps=3, input=1100, cacheRead=500（缺字段记 0）, out=70, effectiveIn=1600, peak=max(100,300,1200)=1200
    //       cacheMissTurns=1, cacheMissInputTokens=300, 全量比例 27.27；可判定域 in=1000 → 30。
    assertCacheMiss(gotMissing, { cacheMissTurns: 1, cacheMissInputTokens: 300, cacheMissRatioPct: 27.27 }, 'ac6-missing-field-cachemiss');
    assertJudgeable(gotMissing, { judgeableInputTokens: 1000, cacheMissRatioOfJudgeablePct: 30 }, 'ac6-missing-field');
    assertMetrics(gotMissing, { steps: 3, inputTokens: 1100, cacheReadTokens: 500, outputTokens: 70, effectiveIn: 1600, peakContext: 1200 }, 'ac6-missing-field-metrics');
    if (gotMissing.cacheMissTurns !== 1) throw new Error('[ac6-missing-field] 缺 cacheReadTokens 字段的 turn 必须计入失效（不得当「无 usage」跳过）');

    // AC6 对照：同形态但**显式** `cacheReadTokens: 0` → 判定结果必须与缺字段**完全一致**。
    const explicitZeroDir = join(tmp, 'ac6-explicit-zero');
    writeSession(explicitZeroDir, [
      tStart(1), step(100, 0, 10), tEnd(1),
      tStart(2), step(300, 0, 30), tEnd(2), // 显式 cr=0
      tStart(3), step(700, 500, 30), tEnd(3),
    ]);
    const gotExplicitZero = aggregatePath(explicitZeroDir);
    assertCacheMiss(gotExplicitZero, { cacheMissTurns: 1, cacheMissInputTokens: 300, cacheMissRatioPct: 27.27 }, 'ac6-explicit-zero-cachemiss');
    assertJudgeable(gotExplicitZero, { judgeableInputTokens: 1000, cacheMissRatioOfJudgeablePct: 30 }, 'ac6-explicit-zero');
    // 全字段逐一相等 = 两条路径等价（缺字段 ≡ 显式 0）。
    for (const k of wantKeys) {
      if (gotMissing[k] !== gotExplicitZero[k]) {
        throw new Error(`[ac6-equivalence] 缺字段与显式 0 的判定结果必须完全一致，但 ${k}: 缺字段 ${gotMissing[k]} != 显式0 ${gotExplicitZero[k]}`);
      }
    }

    console.log(
      `  [self-test] AC1 可判定域分母 judgeableInputTokens（turn1 in=1000 首 turn 排除、turn2 in=500 可判定）: ` +
        `judgeableInputTokens=${gotJudgeable.judgeableInputTokens}（全量 inputTokens=${gotJudgeable.inputTokens}）✓`,
    );
    console.log(
      `  [self-test] AC2 可判定域比例（missIn=50 / judgeable=400）: cacheMissRatioOfJudgeablePct=${gotRatio125.cacheMissRatioOfJudgeablePct} ` +
        `(typeof=${typeof gotRatio125.cacheMissRatioOfJudgeablePct})；judgeableInputTokens=0 时记 0 且不触发门 ✓`,
    );
    console.log(
      `  [self-test] AC3 门按可判定域判红：全量 2% < 10% 但可判定域 20% → FAIL（旧口径会 PASS）；` +
        `两者都<10% → PASS；两者都>10% → FAIL；FAIL 行同印两比例 ✓`,
    );
    console.log(
      `  [self-test] AC3 可判定域精度端到端（阈值 10.001 × 真值 ${rawJPrecise}%，报告值 10）→ 判红不假绿 ✓`,
    );
    console.log(
      `  [self-test] AC4 cacheMissRatioPct（全量分母）语义与数值不变（mix fixture 恒 2，与可判定域 20 是两字段）: ` +
        `cacheMissRatioPct=${gotMix.cacheMissRatioPct} ✓`,
    );
    console.log(
      `  [self-test] AC6 字段缺失 ≡ 0（非首 turn 首步 usage **无 cacheReadTokens 键**）: ` +
        `cacheMissTurns=${gotMissing.cacheMissTurns} cacheMissInputTokens=${gotMissing.cacheMissInputTokens} ` +
        `cacheReadTokens=${gotMissing.cacheReadTokens}（缺字段未计缓存读）；与显式 cacheReadTokens:0 **完全一致** ✓`,
    );

    console.log(`  [self-test] 坏 JSONL → 正确报错（含文件:行号）✓`);
    console.log(
      `  [self-test] steps=${gotFile.steps} inputTokens=${gotFile.inputTokens} cacheReadTokens=${gotFile.cacheReadTokens} ` +
        `outputTokens=${gotFile.outputTokens} effectiveIn=${gotFile.effectiveIn} peakContext=${gotFile.peakContext} ✓`,
    );
    console.log(
      'SELF-TEST OK（合成 zstd fixture 离线自证：多步累加 / effectiveIn=input+cacheRead / ' +
        'peakContext=max(每步 input+cacheRead) / 非 assistant-message 与无 usage 记录被忽略 / 坏 JSONL 被识别 / ' +
        'cacheMissTurns 红-绿两侧 + 逐文件首 turn 粒度 + 分母为 0 边界；未触碰真实会话）',
    );
    console.log(
      '  [self-test] story-097 缓存失效比例门已锁定：超阈值判红 / 未超阈值判绿 / 边界 == 阈值取 >= 判红 / ' +
        '空会话不触发 / flag 合法生效且非法值不静默 / 阈值 0 被拒（合法域 (0, 100]）/ 精度端到端不假绿（默认阈值 ' +
        DEFAULT_CACHE_MISS_RATIO_PCT + '%）',
    );
    return 0;
  } catch (e) {
    console.error('SELF-TEST FAIL: ' + e.message);
    return 1;
  } finally {
    try {
      rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

function usage() {
  console.log(`session_tokens.mjs — 会话 token / 步数统计（零依赖，仅 node:fs/node:path/node:zlib）

用法:
  node scripts/session_tokens.mjs <target> [--json] [--cache-miss-ratio <pct>]
  node scripts/session_tokens.mjs --self-test
  node scripts/session_tokens.mjs --help

参数:
  <target>       会话树「目录」（递归查找其下所有 ${SESSION_FILE}，合并聚合 —— 一个会话树
                 = Lead 会话 + 各成员子会话）或 直接指向「单个」${SESSION_FILE} 文件。
                 相对路径按当前工作目录解析。
  --json         输出机读 JSON（含 steps/inputTokens/cacheReadTokens/outputTokens/effectiveIn/peakContext，
                 以及缓存失效五字段 cacheMissTurns/cacheMissInputTokens/cacheMissRatioPct/
                 judgeableInputTokens/cacheMissRatioOfJudgeablePct）。
  --cache-miss-ratio <pct>
                 缓存失效比例阈值门的阈值（单位 %，合法域 (0, 100]，可带小数），覆盖默认值
                 ${DEFAULT_CACHE_MISS_RATIO_PCT}%。判定：**cacheMissRatioOfJudgeablePct（可判定域比例）>= 阈值** → 判红（exit 1），
                 否则判绿（exit 0）；judgeableInputTokens=0（无可判定 turn）不触发门。
                 cacheMissRatioPct（全量分母）仍输出、语义不变，但**不再决定门的结果**（它会被不可判定的
                 首 turn 输入稀释）。FAIL / PASS 行同时打印两个比例，便于判读「是哪种口径超的」。
                 **0 不允许**：阈值 0 会让任何非空会话恒判红，与零容忍语义相反；
                 零容忍请用极小正值（如 0.01）。传 0 → exit 1 + 人类可读原因（不判红、不回落默认值）。
                 其余非法值（非数字 / 负数 / > 100 / 缺值）同样 exit 1 并给出人类可读原因。
  --self-test    合成最小 zstd fixture（临时目录，结束清理）离线自证口径；不依赖真实会话、不联网。
  --help, -h     打印本帮助（不因缺少 zstd / 无真实会话而失败）。

统计口径（与 issue #25 §复现 内联脚本逐项一致）:
  steps            带 usage 的 assistant/message 记录条数         (= inline steps)
  inputTokens      所有步 usage.inputTokens 之和                  (= inline freshIn)
  cacheReadTokens  所有步 usage.cacheReadTokens 之和              (= inline cacheRead)
  outputTokens     所有步 usage.outputTokens 之和                 (= inline out)
  effectiveIn      inputTokens + cacheReadTokens                  (= inline effectiveIn；注意≠usage.totalTokens)
  peakContext      每步 (inputTokens + cacheReadTokens) 的最大值  (每步 effectiveIn 的 max)

缓存失效口径（C 口径；语义真源 = epic-033〈指标口径〉；turn 边界 = turn/start 记录，data.turn 为 turn 编号）:
  cacheMissTurns        非首 turn 中「turn 首步 cacheReadTokens === 0」的 turn 个数（整数）
  cacheMissInputTokens  这批 turn 的**整个 turn** inputTokens 合计（整数，不是首步那一行）
  cacheMissRatioPct     cacheMissInputTokens / inputTokens × 100，**2 位小数精度**（JSON number，非字符串）；
                        inputTokens=0 时记 0。JSON number 无法保留尾零 → 0 / 50 / 81.82 都是正确输出，
                        「2 位小数精度」只约束数值舍入到 0.01，不要求 50.00 这类「2 位小数字符串」。
  术语：带 usage 步 = assistant/message 且 usage 存在；turn 首步 = 该 turn 内第一条带 usage 的
  assistant/message；turn 内无任何带 usage 步 → 无首步，不参与失效判定。
  首 turn = 该文件内按记录顺序第一个**带 usage 步**的 turn（不是 data.turn === 1，排除时跳过无 usage 的 turn）；
  首 turn 排除粒度 = 每个会话文件（目录 target 下每个子会话各排掉自己那一个）；
  目录聚合时 cacheMissTurns / cacheMissInputTokens 跨文件求和，cacheMissRatioPct 按「合计失效 input ÷
  合计 inputTokens」重算，不取各文件百分比的平均。
  turn 编号重复（1,2,2）或回退（1,2,1）→ 抛错 exit 1（不静默合并）；不连续（1,2,4）/ 不从 1 起（5,6）正常工作。
  防御分支：首个 turn/start 之前的 usage 自成一组并被当作首 turn 排除；整个文件无 turn/start 时按单 turn 处理且不排除；
  turn/start 的 data.turn 缺失或非 number 时，该 turn 用兜底键 anon#N（N 按出现顺序递增）分组，
  与 turn#N 同样参与失效判定，且多个 anon turn 各自独立、不被合并。
  **\`cacheReadTokens\` 字段缺失 ≡ 0**（story-099 / 复核 N-R2-1）：usage 里没有该键时 cr 读作 0，不得当作「无 usage」跳过；
  依据 = 缺该字段的记录满足 totalTokens === inputTokens + outputTokens（与「无缓存可读」自洽）。

可判定域双指标（story-099 / 复核 N-R2-3；**门的判据真源**）:
  judgeableInputTokens          参与失效判定的 turn（= 排掉每文件首 turn 后的 withUsage）的 inputTokens 合计
  cacheMissRatioOfJudgeablePct  cacheMissInputTokens / judgeableInputTokens × 100，2 位小数精度（JSON number）
                                judgeableInputTokens=0 时记 0 且不触发门。
  例：单文件 turn1=1000（首 turn，排除）、turn2=500（可判定）→ judgeableInputTokens=500（不是 1500）。
  全量分母 cacheMissRatioPct 会把 71.5% 无法判定的输入掺进分母（分母稀释），故门改按可判定域判红。

取证纪律（复核 M-10）:
  对 ~/.dsh/sessions/ 取证**必须**先 \`cp -a\` 到 /tmp 冻结快照并记 sha256（\`shasum -a 256\`），
  在快照上跑本脚本；**活目录的数字不可作为结论**——本会话正在写入该目录，文件数与 turn 数会漂移。

运行时依赖: Node ≥ 22.15（zlib.zstdDecompressSync；自测另需 zlib.zstdCompressSync）。

缓存失效比例阈值门（story-097 建、story-099 改判据）:
  默认阈值 ${DEFAULT_CACHE_MISS_RATIO_PCT}%（常量 DEFAULT_CACHE_MISS_RATIO_PCT），可用 --cache-miss-ratio 覆盖；
  判定 **cacheMissRatioOfJudgeablePct（可判定域比例）>= 阈值** → 判红，否则判绿；
  judgeableInputTokens=0（无可判定 turn）不触发门。
  比较用**未舍入**真值（cacheMissInputTokens / judgeableInputTokens × 100），不是已舍入到 2 位的报告值，
  故阈值带 3 位小数时不会假绿 / 假红。
  门结果固定打印到 stderr，固定前缀 CACHE MISS GATE: PASS / CACHE MISS GATE: FAIL
  （两种结果都同时打印可判定域比例、全量比例与阈值），便于脚本 / CI 机器判读。

机读用法（story-097 / 复核 M-8；JSON 消费者必读）:
  - **取 JSON 必须用 2>/dev/null，并用 PIPESTATUS / 直接检查退出码判读门结果**：
    \`cmd --json 2>/dev/null | node -e '…JSON.parse…'\` 的管道退出码是**下游 node 的**，
    门判 FAIL（脚本 exit 1）会被管道**吞掉**；要看真实退出码须 \`… --json 2>/dev/null | cat; echo \${PIPESTATUS[0]}\`
    或先重定向再 \`echo \$?\`。
  - **2>&1 会把 CACHE MISS GATE: 行混进 JSON**：合并后 JSON.parse 必然失败（门行插在 JSON 前面）。

退出码: 0 = 正常 / 自测通过 / 门判 PASS；1 = 用法错误、路径/文件/解析错误、self-test 失败，
  或缓存失效比例门判 FAIL（CACHE MISS GATE: FAIL）。
  坏路径 / 坏文件给出人类可读原因（含路径/行号）到 stderr，不以裸异常栈作为唯一输出。`);
}

function main(argv) {
  let json = false;
  let target = null;
  let ratioRaw;
  let ratioGiven = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      usage();
      return 0;
    } else if (a === '--self-test') {
      return selfTest();
    } else if (a === '--json') {
      json = true;
    } else if (a === '--cache-miss-ratio') {
      ratioGiven = true;
      ratioRaw = argv[i + 1];
      if (ratioRaw === undefined) {
        console.error('错误: --cache-miss-ratio 缺少取值（需 (0, 100] 内的数字，单位 %）；用 --help 查看用法。');
        return 1;
      }
      i += 1;
    } else if (a.startsWith('--cache-miss-ratio=')) {
      ratioGiven = true;
      ratioRaw = a.slice('--cache-miss-ratio='.length);
    } else if (a.startsWith('--')) {
      console.error('未知参数: ' + a + '（用 --help 查看用法）');
      return 1;
    } else if (target === null) {
      target = a;
    } else {
      console.error('多余的参数: ' + a + '（一次只统计一个 target；用 --help 查看用法）');
      return 1;
    }
  }

  // 阈值 flag：非法值不静默回落默认值（AC5），先解析再动文件系统。
  let thresholdPct = DEFAULT_CACHE_MISS_RATIO_PCT;
  if (ratioGiven) {
    const parsed = parseRatioFlag(ratioRaw);
    if (!parsed.ok) {
      console.error('错误: ' + parsed.reason + '；用 --help 查看用法。');
      return 1;
    }
    thresholdPct = parsed.value;
  }

  if (target === null) {
    console.error('缺少输入路径（会话树目录 或 单个 ' + SESSION_FILE + '）；用 --help 查看用法。');
    return 1;
  }

  if (typeof zlib.zstdDecompressSync !== 'function') {
    console.error(`本脚本需要 Node ≥ 22.15（缺少 zlib.zstdDecompressSync）。当前 ${process.version}`);
    return 1;
  }

  let stat;
  try {
    stat = aggregatePath(target);
  } catch (e) {
    console.error('错误: ' + e.message);
    return 1;
  }

  if (json) console.log(JSON.stringify(stat, null, 2));
  else printStats(stat, target);

  // 缓存失效比例阈值门：结果固定到 stderr（stdout 保持纯 JSON / 纯统计），FAIL 即非零退出。
  const gate = evaluateCacheMissGate(stat, thresholdPct);
  console.error(gate.line);
  return gate.passed ? 0 : 1;
}

process.exit(main(process.argv.slice(2)));
