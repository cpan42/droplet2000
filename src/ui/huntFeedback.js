// One guided Droplet match. References to committed boxes distinguish drags
// from taps, auto-hunt and unrelated energy gains without repeating selection.
export class HuntFeedback {
  drag(world, queued) {
    const box = queued || world.droplet.activeBox;
    if (!queued) this.active = box;
    const fast = !queued && box.speedMult > 1;
    if (this.notice && (!fast || this.boost)) return;
    this.boost = fast;
    this.accent = box;
    this.notice = {
      grade: box.grade, count: queued ? box.count : box.initialCount, queued: !!queued,
      speed: fast ? Math.round((box.speedMult - 1) * 100) : 0, until: world.tick + 132,
    };
  }

  clear(event, tick) {
    if (this.rewarded || !this.active || event.clearedBox !== this.active) return;
    this.rewarded = true;
    const gain = Math.round(event.restored * 10) / 10;
    this.notice = { grade: this.active.grade, gain, until: tick + 120 };
  }
}

export function showHuntNotice(el, notice, en) {
  const { grade, count, queued, speed, gain } = notice;
  el.dataset.grade = grade;
  const [badge, label, benefit] = el.children;
  badge.textContent = grade;
  if (notice.group) {
    label.textContent = en ? 'Stealth breakout' : '隐蔽突围';
    benefit.textContent = (en ? 'Prep +' : '注液提速 +') + speed + '%';
  } else if (gain !== undefined) {
    label.textContent = en ? 'Zone cleared' : '猎杀框清空';
    benefit.textContent = gain ? (en ? 'Energy +' : '能量 +') + gain : (en ? 'Energy full' : '能量已满');
  } else {
    label.textContent = en ? (queued ? 'Queued' : 'Locked') + ' · ' + count + (count === 1 ? ' ship' : ' ships')
      : (queued ? '已预排 ' : '已锁定 ') + count + ' 艘';
    benefit.textContent = speed ? (en ? 'Zone speed +' : '框内速度 +') + speed + '%' : '';
  }
}
