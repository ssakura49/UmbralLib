# 世界特效试验场

## 是什么

[打开试验场](https://ssakura49.github.io/UmbralLib/examples/field-lab/)。这里有六类、31 组、69 个展示选项。展示选项包括不同画法、战斗情形和叠加对照，不等于游戏中的技能数。所有分镜都提供可运行的 WebGL 2 源码。Forge 示例单独演示用 Ulib 接口重现射线瞄准、束身亮起和撞点消散。

| 分类 | 分镜源码 | 观察方法 |
| --- | --- | --- |
| 阵纹与场域 | [六曜描光](../examples/field-lab/recipes/sixfold.js)、[三套母版](../examples/field-lab/recipes/sigils.js)、[磁吸力场](../examples/field-lab/recipes/magnetic.js)、[四方缚印](../examples/field-lab/recipes/binding.js)、[天穹收束和瞄准](../examples/field-lab/recipes/convergence.js)、[终末轮盘](../examples/field-lab/recipes/wheel.js) | [磁吸力场](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=magnetic)选受术者第一人称，冻结雾面后单独看旋线，再检查偏瞄与折返。切到[四方缚印](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=binding)的「手动 A / D」场景，命中后交替按键或点页面按钮，比较挣脱、自然到期和施法中断。 |
| 束流与元素 | [射线](../examples/field-lab/recipes/rays.js)、[落柱](../examples/field-lab/recipes/column.js)、[烈焰施法](../examples/field-lab/recipes/flame.js)、[火毒外放](../examples/field-lab/recipes/emission.js)、[吸血与磁力](../examples/field-lab/recipes/vortex.js)、[震荡](../examples/field-lab/recipes/rupture.js) | 从施法者蓄光切到波前跟拍。比较贴地外放、向心退场和震荡裂纹逐段抚平。 |
| 地裂与波带 | [地裂](../examples/field-lab/recipes/fracture.js)、[巢穴裂变](../examples/field-lab/recipes/vents.js)、[逐波闪避](../examples/field-lab/recipes/waves.js)、[凋亡齐射](../examples/field-lab/recipes/barrage.js)、[延迟尸爆](../examples/field-lab/recipes/burst.js) | 看四个引信按默认 12 刻间隔依次收尽；比较[步行过波](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=waves&variant=0)与[跳过低墙](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=waves&variant=1)。尸爆圆线在爆发时保留，随后和余光一起淡出。 |
| 电弧与引力 | [雷击、冲刺与守护](../examples/field-lab/recipes/storm.js)、[连锁惩戒](../examples/field-lab/recipes/relay.js)、[引力与坠界](../examples/field-lab/recipes/gravity.js)、[逆重力场](../examples/field-lab/recipes/lift.js)、[重力锁链](../examples/field-lab/recipes/chains.js) | 看落点固定后的雷枝回击、急转时分层拖尾、[多人连弧](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=storm&variant=2)的独立弧面，以及预警归零时接链。 |
| 声波与位移 | [幽匿声爆](../examples/field-lab/recipes/sonic.js)、[回响判罪](../examples/field-lab/recipes/echo.js)、[共鸣与怒吼](../examples/field-lab/recipes/resonance.js)、[位移与反击](../examples/field-lab/recipes/motion.js)、[龙系预警](../examples/field-lab/recipes/dragon.js) | 比较纯冲击环、每个回响点独立倒计时和跟随身体的状态纹。切机位检查位移前后世界落点是否稳定。 |
| 防护与状态 | [贴身防护](../examples/field-lab/recipes/guard.js)、[裂界与余烬](../examples/field-lab/recipes/ember.js)、[增援与状态](../examples/field-lab/recipes/summon.js)、[逐击反馈](../examples/field-lab/recipes/impact.js) | 查看多种防护并存及[同击叠加](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=impact&variant=5)，对比触发瞬间、持续留痕与解除。 |

### 原有分镜的材质索引

| 配方 | 可复用的做法 | 源码 |
| --- | --- | --- |
| 猎杀射线、裁决射线 | 独立的细线瞄准期、快速贯通、双股错相螺旋、场景受光、近端保护。撞点光丝的亮头继续向外，尾端追上并变细。径向模糊对受击和擦过使用不同权重。 | [时间轴](../examples/field-lab/recipes/rays.js) · [束体和受光](../examples/field-lab/shaders/rays.frag) · [屏幕边缘模糊](../examples/field-lab/shaders/peripheral.frag) |
| 翠玉之光 | 移动或固定的目标锚点。顶球、向下刷新的束体和脚底符文独立绘制。束尾沿发射方向离场，顶部光球破碎。 | [时间轴](../examples/field-lab/recipes/column.js) · [落柱材质](../examples/field-lab/shaders/column.frag) |
| 烈焰、剧毒 | 火壳赤道保留火墙，两极渐透。毒雾从脚底沿地面向外扩开，稀薄边沿由雾体自身形成，微粒按各自寿命消散。 | [时间轴](../examples/field-lab/recipes/emission.js) · [外放材质](../examples/field-lab/shaders/emission.frag) |
| 吸血、磁力 | 吸血贴地薄雾与淡上半球分层。磁力以平面的中心暗坑和向内盘旋的物质表现牵引。退场先减弱边缘，再收拢余雾。 | [时间轴](../examples/field-lab/recipes/vortex.js) · [内收材质](../examples/field-lab/shaders/vortex.frag) |
| 震荡 | 锁定世界落点，依次推进冲击。相邻裂纹受各自的影响范围约束，并在退场时逐段抚平、淡出。 | [时间轴](../examples/field-lab/recipes/rupture.js) · [冲击面](../examples/field-lab/shaders/rupture.frag) |
| 静界、六曜、断锋法阵 | 三套完整原纹样，分别保留独立的几何结构。底层刻纹固定，旋转流光与离地薄雾分开推进，预警、释放和退场分层控制。 | [纹样与光丝](../examples/field-lab/recipes/sigils.js) · [扫光和薄雾](../examples/field-lab/shaders/sigils.frag) |

## 为什么这样拆分

游戏提供地面点、起点、终点、真实受击、取消原因和技能年龄。示例用这些输入求可见几何、材料和亮度。范围圈、方向线等关键提示可单独绘制，关闭受光、雾丝或后处理时仍能读清危险区域。随机只依赖稳定种子和年龄，倒回时间轴或切换机位会重现同一批光丝。

原有三套法阵母版把底纹存为通道遮罩，颜色、扫光和阶段包络分别计算。切换款式复用一张 2048 像素遮罩。纹上光丝和场景共用遮挡测试，场景深度也供前景遮挡与受光使用。贴地纹样、离地雾和粒子可按画质各自降级。

### 取用单笔描光与贴纹光雾

打开[折弦](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=sixfold&variant=0)、[弧瓣](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=sixfold&variant=1)或[叠星](https://ssakura49.github.io/UmbralLib/examples/field-lab/?effect=sixfold&variant=2)。演示按主环、内层星纹、中层连弦、外层六印、沿边符句分组，组内先主体后细节。60.4 刻收笔，61.65 刻合阵一闪，113 刻起分层熄灭，142 刻清空。同一个圆始终只有一个笔尖。

[单笔时钟](../examples/field-lab/recipes/stroke-clock.js)可以脱离石庭使用。在浏览器模块内创建一次采样器，按笔程组织等比变换和单起点 SVG 子路径。相交处需要断开墨迹时，把留白长度写在前一段末尾；笔尖会走过空白，不会在两端同时发亮。下面的长度和坐标都用画布单位：

```js
import { createTracer, progress } from './recipes/stroke-clock.js';
const trace = createTracer();
const mat = new DOMMatrix();
const lane = trace({ id: 0, name: '断弦', group: 0, step: 0, start: 2, span: 8 }, [
  [mat, 'M0 0L40 0', 3, 0, 1, false, 10],
  [mat, 'M50 0L90 0', 3, 0],
]);
// 第 6 刻笔尖正在穿越空隙。第一段已画完，第二段还没开始。
const fractions = lane.parts.map(part => progress(part, 6)); // [1, 0]
const middleTick = lane.parts[1].when(0.5); // 第二段中点的落笔时间
```

[地面亮纹](../examples/field-lab/shaders/sixfold-seal.frag)和[雾根](../examples/field-lab/shaders/sixfold-roots.frag)使用同一组阵面坐标、流光相位和消散权重。两份 2048² 遮罩分别存完整笔画和符文。常雾只从符文升起，移动雾取流光与真实笔画的交集。[上浮体雾](../examples/field-lab/shaders/sixfold-plume.frag)沿高度逐渐散开。选「光雾特写」，分别关闭旋转流光、符文常雾或能量光雾，检查静止、运动与无雾三种对照。

### 复用分镜

[目录](../examples/field-lab/catalog.js)中每个分组的键对应同名配方文件。用 `?effect=组键&variant=序号` 分享画法，序号按界面顺序从 0 起算；旧的六组链接仍有效。分镜内编号由目录的 `order` 映射，不能直接当作网址序号。地址只记录组与画法。空格暂停，左右键逐刻，Shift 加左右键微调 0.05 刻。

[播放器](../examples/field-lab/lab.js)按当前分组加载配方。[渲染器](../examples/field-lab/renderer.js)装配着色器与共用场景片段；需要独立控制动作节拍时可参考[分镜时钟](../examples/field-lab/recipes/timelines.js)。固定落点、跟随目标与模型局部挂点需分开传递。接入游戏后由实际事件决定锁定、命中和中断；试验场的接触闪光、按键和移动只重演视觉时序。

## 怎么跑和怎么接入

在仓库根目录运行下面的命令，从本地浏览器打开 `http://127.0.0.1:8000/`。页面支持暂停、按刻取样、切换机位与前景遮挡。`1.0×` 使用每秒 12 源刻，相当于 20 TPS 时间轴的 0.6 倍。需要按游戏计时时选择「游戏原速」。

```console
python -m http.server 8000 --bind 127.0.0.1 --directory examples/field-lab
```

- 用 Forge 接入时，优先从 [FieldLabRays](../examples/field-lab/FieldLabRays.java) 的撞点和发射线取用。示例使用 `EnergyGeometry.vertex`、`energyType` 与独立批次。通用刻纹几何可以使用 `SigilRingGeometry`。三套新法阵的纹样、空间雾与扫光需要按各自配方实现。
- 普通画质在 `AFTER_PARTICLES` 提交。光影启用后由 `PostComposite` 延后，确保同帧只提交一次。引擎内的解析深度和环境受光可参考[程序化光效](procedural-effects.md)与[连续场景受光](scene-light-composite.md)。
- 实装前用同一机位对照瞄准与发射，检查撞点光丝尾端向前追赶。法阵用顶视核对固定纹样，用低位侧视核对扫光与离地雾；再看遮挡、主动中断和最后一帧。接入场域效果时分别压测 1、4、8 个代理，记录关闭与开启装饰层时的帧时间中位数和 P95。先降低雾样本和装饰光丝密度，范围提示保留。

Forge 47.4.23／Java 17 的 `effects-rays` 与 `effects-rays-bsl` 两组使用[渲染夹具](../examples/rendering-smoke/README.md)复跑。两组各绘制 48 帧，普通画质在常规阶段绘制，BSL 10.1 组全部由延后合成提交。新增分镜仅在浏览器中验证。其余场域、环境受光、屏幕模糊和法阵的游戏端接入与 NeoForge 均待验证。
