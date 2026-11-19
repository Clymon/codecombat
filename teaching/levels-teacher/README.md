# 教师参考（自动生成）

来自最终解析场景；修改对应源定义后重新生成。此目录不能作为学生静态资源发布。

## 1 · 把粮袋推进仓

第 1 节 · revision 3 · [源定义](../level-definitions/1.json)

### 场景 0 · 主场景

- 沿岸边小路行动
- 把粮袋推进仓门

```python
hero.moveLeft()
hero.moveDown()
hero.moveRight(2)
```

## 2 · 放下码头跳板

第 1 节 · revision 5 · [源定义](../level-definitions/2.json)

### 场景 0 · 主场景

- 沿岸边小路行动
- 把跳板搭到船上
- 麦袋放到岸边木托上

```python
hero.moveRight()
hero.wait()
```

## 3 · 点亮河湾三盏灯

第 3 节 · revision 3 · [源定义](../level-definitions/3.json)

### 场景 0 · 主场景

- 沿岸边小路行动
- 点亮三盏航灯
- 到缆桩旁送船出发

```python
for lamp in range(3):
    hero.moveRight()
    hero.wait()
hero.moveRight()
```

## 4 · 训练营①：放飞求援信鸽

第 1 节 · revision 3 · [源定义](../level-definitions/4.json)

### 场景 0 · 主场景

- 留在田间小路上，避开守卫的盾牌
- 接过守卫的求援信
- 在高坡鸽台放飞信鸽

```python
hero.moveRight()
hero.moveUp()
```

## 5 · 训练营②：给粮车开门

第 1 节 · revision 4 · [源定义](../level-definitions/5.json)

### 场景 0 · 主场景

- 沿村道安全通过北门
- 报出粮车到达的消息
- 走到值房窗下
- 让车夫把粮车推到卸粮坪

```python
hero.moveRight()
print("粮车到了")
hero.moveRight()
```

## 6 · 浅湾救鲸

第 3 节 · revision 4 · [源定义](../level-definitions/6.json)

### 场景 0 · 主场景

- 沿小路走到绞盘
- 提起渔网，让小鲸鱼游出浅湾

```python
hero.moveUp()
hero.moveRight()
depth = hero.readDepth()
for meter in range(depth):
    hero.lowerHook()
hero.liftHook()
```

## 7 · 领取能量石，交给出口机关

第 1 节 · revision 5 · [源定义](../level-definitions/7.json)

### 场景 0 · 补给箱有 2 块能量石

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
stones = hero.take("补给箱")
hero.moveRight(2)
hero.give("出口机关", stones)
```

### 场景 1 · 补给箱有 4 块能量石

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
stones = hero.take("补给箱")
hero.moveRight(2)
hero.give("出口机关", stones)
```

## 8 · 第2节 · 修好机关，送出剩余材料

第 2 节 · revision 5 · [源定义](../level-definitions/8.json)

### 场景 0 · 领取 5 块，维修用2块

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
total = hero.take("补给箱")
hero.moveRight()
hero.give("维修机关", 2)
remaining = total - 2
hero.moveRight()
hero.give("出口机关", remaining)
```

### 场景 1 · 领取 6 块，维修用2块

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
total = hero.take("补给箱")
hero.moveRight()
hero.give("维修机关", 2)
remaining = total - 2
hero.moveRight()
hero.give("出口机关", remaining)
```

## 9 · 第2节 · 补给站：开门才取宝石

第 2 节 · revision 4 · [源定义](../level-definitions/9.json)

### 场景 0 · 补给站开放，有宝石

- 不闯关闭的门岗
- 收集全部1颗宝石
- 完成补给后从下方法阵撤离

```python
if pathOpen("right"):
    hero.moveRight()
    hero.moveLeft()
hero.moveDown()
```

### 场景 1 · 补给站关闭，直接撤离

- 不闯关闭的门岗
- 完成补给后从下方法阵撤离

```python
if pathOpen("right"):
    hero.moveRight()
    hero.moveLeft()
hero.moveDown()
```

## 10 · 第2节 · 岔路取宝，回营报到

第 2 节 · revision 5 · [源定义](../level-definitions/10.json)

### 场景 0 · 左路开放

- 不闯关闭的门岗
- 收集全部1颗宝石
- 带宝石抵达北侧法阵

```python
if pathOpen("left"):
    hero.moveLeft()
    hero.moveRight()
else:
    hero.moveRight()
    hero.moveLeft()
hero.moveUp()
```

### 场景 1 · 右路开放

- 不闯关闭的门岗
- 收集全部1颗宝石
- 带宝石抵达北侧法阵

```python
if pathOpen("left"):
    hero.moveLeft()
    hero.moveRight()
else:
    hero.moveRight()
    hero.moveLeft()
hero.moveUp()
```

## 11 · 第2节 · 门开且安全才走

第 2 节 · revision 4 · [源定义](../level-definitions/11.json)

### 场景 0 · 门开 / 无尖刺

- 不撞石墙
- 收集全部1颗宝石
- 启动法阵并传送

```python
if pathOpen("right") and nextTileSafe():
    hero.moveRight()
else:
    hero.moveDown()
```

### 场景 1 · 门开 / 有尖刺

- 避开尖刺和石墙
- 收集全部1颗宝石
- 启动法阵并传送

```python
if pathOpen("right") and nextTileSafe():
    hero.moveRight()
else:
    hero.moveDown()
```

### 场景 2 · 门关 / 无尖刺

- 不闯关闭的门岗
- 收集全部1颗宝石
- 启动法阵并传送

```python
if pathOpen("right") and nextTileSafe():
    hero.moveRight()
else:
    hero.moveDown()
```

## 12 · 用手里的金币支付通行费

第 2 节 · revision 5 · [源定义](../level-definitions/12.json)

### 场景 0 · 领取 5 枚金币

- 不闯关闭的门岗
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
coins = hero.take("补给箱")
if coins >= 4:
    hero.moveUp()
    hero.give("守卫", 4)
elif coins >= 2:
    hero.moveRight()
    hero.give("守卫", 2)
else:
    hero.moveDown()
    hero.give("守卫", 1)
```

### 场景 1 · 领取 4 枚金币

- 不闯关闭的门岗
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
coins = hero.take("补给箱")
if coins >= 4:
    hero.moveUp()
    hero.give("守卫", 4)
elif coins >= 2:
    hero.moveRight()
    hero.give("守卫", 2)
else:
    hero.moveDown()
    hero.give("守卫", 1)
```

### 场景 2 · 领取 2 枚金币

- 不闯关闭的门岗
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
coins = hero.take("补给箱")
if coins >= 4:
    hero.moveUp()
    hero.give("守卫", 4)
elif coins >= 2:
    hero.moveRight()
    hero.give("守卫", 2)
else:
    hero.moveDown()
    hero.give("守卫", 1)
```

### 场景 3 · 领取 1 枚金币

- 不闯关闭的门岗
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
coins = hero.take("补给箱")
if coins >= 4:
    hero.moveUp()
    hero.give("守卫", 4)
elif coins >= 2:
    hero.moveRight()
    hero.give("守卫", 2)
else:
    hero.moveDown()
    hero.give("守卫", 1)
```

## 13 · 按订单给粮船装货

第 3 节 · revision 5 · [源定义](../level-definitions/13.json)

### 场景 0 · 渡口补货

- 安全抵达码头岗位
- 按这趟订单装齐粮袋

```python
bags = hero.readOrder()
hero.moveRight(2)
for bag in range(bags):
    hero.loadSack()
```

### 场景 1 · 粮仓补货

- 安全抵达码头岗位
- 按这趟订单装齐粮袋

```python
bags = hero.readOrder()
hero.moveRight(2)
for bag in range(bags):
    hero.loadSack()
```

## 14 · 第3节 · 接通三个继电开关

第 3 节 · revision 4 · [源定义](../level-definitions/14.json)

### 场景 0 · 主场景

- 不撞石墙
- 按顺序点亮指定开关
- 启动法阵并传送

```python
for number in range(1, 4):
    hero.moveRight()
    hero.press(number)
```

## 15 · 第3节 · 绕过短路开关

第 3 节 · revision 4 · [源定义](../level-definitions/15.json)

### 场景 0 · 主场景

- 不误按接地板，不撞墙
- 按顺序点亮指定开关
- 启动法阵并传送

```python
for number in range(2, 7, 2):
    hero.moveRight(2)
    hero.press(number)
```

## 16 · 第3节 · 每座炉座装一块能量石

第 3 节 · revision 5 · [源定义](../level-definitions/16.json)

### 场景 0 · 2 块能量石，2 座炉座

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
count = hero.take("补给箱")
for i in range(count):
    hero.moveRight()
    hero.give("炉座", 1)
```

### 场景 1 · 4 块能量石，4 座炉座

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
count = hero.take("补给箱")
for i in range(count):
    hero.moveRight()
    hero.give("炉座", 1)
```

### 场景 2 · 5 块能量石，5 座炉座

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
count = hero.take("补给箱")
for i in range(count):
    hero.moveRight()
    hero.give("炉座", 1)
```

## 17 · 第4节 · 重启矿道传送门

第 4 节 · revision 6 · [源定义](../level-definitions/17.json)

### 场景 0 · 西矿道 · 两座炉

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
remaining = hero.take("补给箱")
while remaining > 0:
    hero.moveRight()
    hero.give("炉座", 2)
    remaining -= 2
hero.moveRight()
```

### 场景 1 · 东矿道 · 三座炉

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
remaining = hero.take("补给箱")
while remaining > 0:
    hero.moveRight()
    hero.give("炉座", 2)
    remaining -= 2
hero.moveRight()
```

## 18 · 第4节 · 别向空箱索要材料

第 4 节 · revision 5 · [源定义](../level-definitions/18.json)

### 场景 0 · 箱里有3块，装完就停

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 在终点石板停下

```python
remaining = hero.take("补给箱")
while remaining > 0:
    hero.moveRight()
    hero.give("炉座", 1)
    remaining -= 1
    print(remaining)
```

### 场景 1 · 箱子已空，不用装填

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 在终点石板停下

```python
remaining = hero.take("补给箱")
while remaining > 0:
    hero.moveRight()
    hero.give("炉座", 1)
    remaining -= 1
    print(remaining)
```

## 19 · 第4节 · 沿途充能，找到信标

第 4 节 · revision 2 · [源定义](../level-definitions/19.json)

### 场景 0 · 信标在前方2格

- 不撞石墙
- 点亮沿路全部2块石板
- 到达信标并传送

```python
while not hero.atBeacon():
    hero.wait()
    hero.moveRight()
```

### 场景 1 · 信标在前方4格

- 不撞石墙
- 点亮沿路全部4块石板
- 到达信标并传送

```python
while not hero.atBeacon():
    hero.wait()
    hero.moveRight()
```

### 场景 2 · 信标就在起点

- 不撞石墙
- 到达信标并传送

```python
while not hero.atBeacon():
    hero.wait()
    hero.moveRight()
```

## 20 · 第4节 · 等巡逻走开再前进

第 4 节 · revision 2 · [源定义](../level-definitions/20.json)

### 场景 0 · 巡逻场景1

- 避开巡逻警戒圈
- 到达信标并传送

```python
while not hero.atBeacon():
    if nextTileSafe():
        hero.moveRight()
    else:
        hero.wait()
```

### 场景 1 · 巡逻场景2

- 避开巡逻警戒圈
- 到达信标并传送

```python
while not hero.atBeacon():
    if nextTileSafe():
        hero.moveRight()
    else:
        hero.wait()
```

## 21 · 第4节 · 过门岗，修复信标路

第 4 节 · revision 3 · [源定义](../level-definitions/21.json)

### 场景 0 · 上行 2 格

- 不闯关闭的门岗
- 点亮沿路全部2块石板
- 获得守卫放行
- 抵达门岗
- 到达信标并传送

```python
hero.moveRight()
print("自己人")
hero.moveRight(2)
while not hero.atBeacon():
    hero.moveUp()
    hero.wait()
```

### 场景 1 · 上行 3 格

- 不闯关闭的门岗
- 点亮沿路全部3块石板
- 获得守卫放行
- 抵达门岗
- 到达信标并传送

```python
hero.moveRight()
print("自己人")
hero.moveRight(2)
while not hero.atBeacon():
    hero.moveUp()
    hero.wait()
```

## 22 · 样关①：把追兵引进陷阱

第 5 节 · revision 1 · [源定义](../level-definitions/22.json)

### 场景 0 · 主场景

- 英雄存活
- 让追兵踩中尖刺
- 完成沿路任务，从楼梯离开

```python
hero.moveUp(2)
hero.moveDown(2)
hero.moveRight(4)
```

## 23 · 样关②：救出弓箭手

第 5 节 · revision 1 · [源定义](../level-definitions/23.json)

### 场景 0 · 主场景

- 英雄和弓手存活
- 击破牢门，救出弓手
- 击败重甲守卫
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
hero.moveUp()
hero.attack("牢门")
hero.attack("牢门")
hero.moveDown()
hero.moveRight(2)
hero.attack("重甲守卫")
hero.attack("重甲守卫")
hero.attack("重甲守卫")
hero.attack("重甲守卫")
hero.moveRight(3)
```

## 24 · 样关③：启动三座信号台

第 5 节 · revision 2 · [源定义](../level-definitions/24.json)

### 场景 0 · 主场景

- 不撞石墙
- 点亮信号台 1
- 点亮信号台 2
- 点亮信号台 3
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
for i in range(3):
    hero.moveUp(2)
    print("点火")
    hero.moveDown(2)
    hero.moveRight(2)
```

## 25 · 样关④：守住营地入口

第 5 节 · revision 2 · [源定义](../level-definitions/25.json)

### 场景 0 · 三名敌人，分批到来

- 英雄和营火存活
- 保护营火，击败全部敌人
- 击退全部增援，守住营地

```python
while not isVictory():
    enemy = hero.findNearestEnemy()
    if enemy:
        hero.attack(enemy)
```

### 场景 1 · 四名敌人，间隔变短

- 英雄和营火存活
- 保护营火，击败全部敌人
- 击退全部增援，守住营地

```python
while not isVictory():
    enemy = hero.findNearestEnemy()
    if enemy:
        hero.attack(enemy)
```

## 26 · 攻击教学：击破第一扇牢门

第 1 节 · revision 1 · [源定义](../level-definitions/26.json)

### 场景 0 · 主场景

- 不撞石墙
- 击破牢门（40 → 0）
- 完成沿路任务，从楼梯离开

```python
hero.attack("牢门")
hero.attack("牢门")
hero.moveRight(2)
```

## 27 · 救援挑战：让弓箭手加入

第 1 节 · revision 1 · [源定义](../level-definitions/27.json)

### 场景 0 · 主场景

- 英雄和弓手存活
- 击破牢门，救出弓手
- 击败重甲守卫
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
hero.moveUp()
hero.attack("牢门")
hero.attack("牢门")
hero.moveDown()
hero.moveRight(2)
hero.attack("重甲守卫")
hero.attack("重甲守卫")
hero.attack("重甲守卫")
hero.attack("重甲守卫")
hero.moveRight(3)
```

## 28 · 信号教学：走近后再点火

第 3 节 · revision 1 · [源定义](../level-definitions/28.json)

### 场景 0 · 主场景

- 不撞石墙
- 点亮信号台
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
hero.moveUp(2)
print("点火")
hero.moveDown(2)
hero.moveRight(2)
```

## 29 · 雾港引航

第 3 节 · revision 3 · [源定义](../level-definitions/29.json)

### 场景 0 · 主场景

- 安全抵达码头岗位
- 引导来船经过三座浮标靠岸

```python
hero.moveRight()
for number in range(3, 0, -1):
    print(number)
```

## 30 · 观察教学：找到敌人再攻击

第 2 节 · revision 2 · [源定义](../level-definitions/30.json)

### 场景 0 · 遇到落单斥候

- 不撞石墙
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
enemy = hero.findNearestEnemy()
hero.attack(enemy)
hero.moveRight(2)
```

### 场景 1 · 遇到门廊哨兵

- 不撞石墙
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
enemy = hero.findNearestEnemy()
hero.attack(enemy)
hero.moveRight(2)
```

## 31 · 判断教学：没有敌人就不攻击

第 2 节 · revision 2 · [源定义](../level-definitions/31.json)

### 场景 0 · 通道里有斥候

- 不撞石墙
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
enemy = hero.findNearestEnemy()
if enemy:
    hero.attack(enemy)
hero.moveRight(2)
```

### 场景 1 · 空通道，没有敌人

- 不撞石墙
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
enemy = hero.findNearestEnemy()
if enemy:
    hero.attack(enemy)
hero.moveRight(2)
```

### 场景 2 · 换岗了，遇到另一名哨兵

- 不撞石墙
- 完成沿路任务，从楼梯离开

```python
hero.moveRight()
enemy = hero.findNearestEnemy()
if enemy:
    hero.attack(enemy)
hero.moveRight(2)
```

## 32 · 守营准备：等待与胜利条件

第 4 节 · revision 2 · [源定义](../level-definitions/32.json)

### 场景 0 · 主场景

- 英雄和营火存活
- 保护营火，击败全部敌人
- 击退全部增援，守住营地

```python
print(isVictory())
hero.wait(1)
enemy = hero.findNearestEnemy()
if enemy:
    hero.attack(enemy)
```

## 33 · while挑战：守住分批增援

第 4 节 · revision 2 · [源定义](../level-definitions/33.json)

### 场景 0 · 三名敌人，分批到来

- 英雄和营火存活
- 保护营火，击败全部敌人
- 击退全部增援，守住营地

```python
while not isVictory():
    enemy = hero.findNearestEnemy()
    if enemy:
        hero.attack(enemy)
```

### 场景 1 · 四名敌人，间隔变短

- 英雄和营火存活
- 保护营火，击败全部敌人
- 击退全部增援，守住营地

```python
while not isVictory():
    enemy = hero.findNearestEnemy()
    if enemy:
        hero.attack(enemy)
```

## 50 · 给两座炉子分燃料

第 2 节 · revision 1 · [源定义](../level-definitions/50.json)

### 场景 0 · 燃料车送来 6 块

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
total = hero.take("补给箱")
west = total // 2
hero.moveLeft()
hero.give("西炉", west)
hero.moveRight(2)
hero.give("东炉", total - west)
```

### 场景 1 · 燃料车送来 9 块

- 不撞石墙
- 从补给箱领取物品
- 完成实际交付，开启出口
- 启动法阵并传送

```python
total = hero.take("补给箱")
west = total // 2
hero.moveLeft()
hero.give("西炉", west)
hero.moveRight(2)
hero.give("东炉", total - west)
```
