  /* ---------- 修接：底座 ↔ 回转座 之间那道缝 ---------- */
  /**
   * 源模型里「回转座」（机械臂_大臂02）的底板悬在「底座」（工作台_工装04）顶面上方，
   * 侧看是一圈 3~9 cm 宽、透着阴影的黑缝 —— 视觉上就是机械臂从底座上断了一节。
   * 更麻烦的是底板本身是斜的（外沿高度差约 0.15，≈8°），所以任何“一圈等高”的补丁
   * 都会一头戳穿底板、一头又漏缝（试过锥面 / 止口环 / 圆环，都不行）。
   *
   * 这里改成**逐角度贴合**：绕 J1 轴把底板下沿量成 96 档轮廓（rimY / rimR），
   * 再从底座顶面（r≈0.28，埋进筒身里）拉起一片贴着这条轮廓的裙面。
   * 这片裙面挂在 RIG_J1 上跟着回转座一起转 —— 底板转到哪，它贴到哪，永远是严丝合缝的。
   * 它的下沿半径 0.276 加上 J1 与底座轴心 7.7 cm 的偏心仍在底筒半径 0.372 以内，
   * 所以转起来下沿始终埋在底筒里，不会甩出一圈飞边。
   */
  #buildNeck() {
    const yoke = this.root.getObjectByName('机械臂_大臂02');
    const base = this.root.getObjectByName('工作台_工装04');
    const j1 = this.root.getObjectByName('RIG_J1');
    if (!yoke || !base || !j1) return;

    this.root.updateMatrixWorld(true);

    const bbBase = new THREE.Box3().setFromObject(base);
    const topY = bbBase.max.y;                       // 底座顶面
    const bcx = (bbBase.min.x + bbBase.max.x) / 2;
    const bcz = (bbBase.min.z + bbBase.max.z) / 2;

    const jp = new THREE.Vector3();
    j1.getWorldPosition(jp);                         // 回转轴位置：颈座要绕它做回转体

    const v = new THREE.Vector3();

    // 底座筒身外径（取顶面下方一段，避开顶沿倒角与底部安装耳）
    let rBody = 0;
    base.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        if (v.y > topY - 0.16 && v.y < topY - 0.03) {
          rBody = Math.max(rBody, Math.hypot(v.x - bcx, v.z - bcz));
        }
      }
    });
    if (!rBody) return;

    // 逐角度量回转座底板下沿（绕 J1 轴取角），得到 (rimY, rimR)
    const N = 96;
    const rimY = new Array(N).fill(Infinity);
    const rimR = new Array(N).fill(0);
    yoke.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const r = Math.hypot(v.x - jp.x, v.z - jp.z);
        if (r < rBody * 0.72 || r > rBody * 1.75) continue;
        if (v.y < topY - 0.14 || v.y > topY + 0.26) continue;
        const a = Math.atan2(v.z - jp.z, v.x - jp.x) / (Math.PI * 2);
        const k = ((Math.round(a * N) % N) + N) % N;
        if (v.y < rimY[k]) { rimY[k] = v.y; rimR[k] = r; }
      }
    });

    const known = [];
    for (let k = 0; k < N; k++) if (Number.isFinite(rimY[k])) known.push(k);
    if (known.length < 8) return;

    // 空档（回转座正面 U 形开口那几档）按左右最近已知档线性补齐
    for (let k = 0; k < N; k++) {
      if (Number.isFinite(rimY[k])) continue;
      let a = k, b = k;
      while (!Number.isFinite(rimY[(a + N) % N])) a--;
      while (!Number.isFinite(rimY[b % N])) b++;
      const ya = rimY[(a + N) % N], yb = rimY[b % N];
      const ra = rimR[(a + N) % N], rb = rimR[b % N];
      const t = (k - a) / (b - a);
      rimY[k] = ya + (yb - ya) * t;
      rimR[k] = ra + (rb - ra) * t;
    }
    // 别让 U 形开口那几档把裙面顶得太高，否则会从底板上面鼓出来
    const capY = topY + 0.10;

    const smooth = arr => {
      let cur = arr.slice();
      for (let pass = 0; pass < 3; pass++) {
        const nxt = cur.slice();
        for (let k = 0; k < N; k++) {
          nxt[k] = (cur[(k - 1 + N) % N] + cur[k] * 2 + cur[(k + 1) % N]) / 4;
        }
        cur = nxt;
      }
      return cur;
    };
    const sy = smooth(rimY.map(y => Math.min(y, capY)));
    const sr = smooth(rimR);

    // 裙面：下沿埋进底筒，上沿逐角度贴住底板下沿（上探 6 mm 塞进件里，避免出现亮线）
    const ROWS = 5;
    const yb = topY - 0.055;
    const rb = rBody * 0.745;
    const pos = [];
    for (let k = 0; k <= N; k++) {
      const i = k % N;
      const a = (k / N) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ty = sy[i] + 0.006;
      const tr = Math.max(sr[i] - 0.006, rb + 0.004);
      for (let row = 0; row < ROWS; row++) {
        const t = row / (ROWS - 1);
        const e = 0.55 * t + 0.45 * t * t;         // 下缓上急，像一圈铸出来的过渡圆角
        const r = rb + (tr - rb) * e;
        const y = yb + (ty - yb) * (0.75 * t + 0.25 * t * t);
        pos.push(jp.x + r * ca, y, jp.z + r * sa);
      }
    }
    const idx = [];
    for (let k = 0; k < N; k++) {
      for (let row = 0; row < ROWS - 1; row++) {
        const a0 = k * ROWS + row, b0 = (k + 1) * ROWS + row;
        idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.applyMatrix4(new THREE.Matrix4().copy(j1.matrixWorld).invert());   // 转进 J1 局部坐标

    const src = yoke.userData.matOriginal || yoke.material;
    const mat = src ? src.clone() : new THREE.MeshStandardMaterial({ color: 0xe0e2e0, roughness: 0.4 });
    mat.side = THREE.DoubleSide;

    const neck = new THREE.Mesh(geo, mat);
    neck.name = 'NECK_FIX';
    neck.castShadow = false;                 // 不在底板下沿压黑边 —— 那正是要消掉的东西
    neck.receiveShadow = true;
    neck.frustumCulled = false;
    j1.add(neck);                            // 挂 J1：跟着回转座一起转，永远贴合

    const ys = sy.filter(Number.isFinite);
    this.neckInfo = {
      topY: +topY.toFixed(3), rBody: +rBody.toFixed(3),
      rimMin: +Math.min(...ys).toFixed(3), rimMax: +Math.max(...ys).toFixed(3),
      rows: ROWS, seg: N
    };
    console.info('[Twin] 补颈座：', JSON.stringify(this.neckInfo));
  }
