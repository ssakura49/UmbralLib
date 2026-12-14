# 世界特效试验场

## 是什么

Summy Threat 在此提供六组独立的特效配方，用于比较发射、受击、场域流动和退场。浏览器示例包含各组完整的 WebGL 2 源码和演算时间轴。Forge 示例用现有 Ulib 接口重现射线瞄准、束身亮起和撞点向外消散。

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

法阵把底纹存为通道遮罩，颜色、扫光和阶段包络分别计算。切换款式复用一张 2048 像素遮罩。纹上光丝和场景共用遮挡测试，场景深度也供前景遮挡与受光使用。贴地纹样、离地雾和粒子可按画质各自降级。

## 怎么跑和怎么接入

在仓库根目录运行下面的命令，从本地浏览器打开 `http://127.0.0.1:8000/`。页面支持暂停、按刻取样、切换机位与前景遮挡。`1.0×` 使用每秒 12 源刻，相当于 20 TPS 时间轴的 0.6 倍。需要按游戏计时时选择「游戏原速」。

```console
python -m http.server 8000 --bind 127.0.0.1 --directory examples/field-lab
```

- 用 Forge 接入时，优先从 [FieldLabRays](../examples/field-lab/FieldLabRays.java) 的撞点和发射线取用。示例使用 `EnergyGeometry.vertex`、`energyType` 与独立批次。通用刻纹几何可以使用 `SigilRingGeometry`。三套新法阵的纹样、空间雾与扫光需要按各自配方实现。
- 普通画质在 `AFTER_PARTICLES` 提交。光影启用后由 `PostComposite` 延后，确保同帧只提交一次。引擎内的解析深度和环境受光可参考[程序化光效](procedural-effects.md)与[连续场景受光](scene-light-composite.md)。
- 实装前用同一机位对照瞄准与发射，检查撞点光丝尾端向前追赶。法阵用顶视核对固定纹样，用低位侧视核对扫光与离地雾；再看遮挡、主动中断和最后一帧。接入场域效果时分别压测 1、4、8 个代理，记录关闭与开启装饰层时的帧时间中位数和 P95。先降低雾样本和装饰光丝密度，范围提示保留。

Forge 47.4.23／Java 17 的 `effects-rays` 与 `effects-rays-bsl` 两组使用[渲染夹具](../examples/rendering-smoke/README.md)复跑。两组各绘制 48 帧，普通画质在常规阶段绘制，BSL 10.1 组全部由延后合成提交。其余场域、环境受光、屏幕模糊和三套法阵以浏览器配方交付，游戏端接入与 NeoForge 待验证。
