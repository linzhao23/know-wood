import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createStoolViewer, JOINTS } from './stool3d.js';
import { initSawingLab } from './labs/sawing.js';
import { initDryingLab } from './labs/drying.js';
import { initSandingLab } from './labs/sanding.js';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 1. 顶部阅读进度条
const progressBar = document.querySelector('.progress span');
if (progressBar) {
  gsap.to(progressBar, {
    scaleX: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: document.documentElement,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.25,
    },
  });
}

// 2. 右侧章节导航高亮
const navLinks = Array.from(document.querySelectorAll('.chapter-nav a'));
const setActiveNav = (id) => {
  navLinks.forEach((a) => {
    a.classList.toggle('active', a.getAttribute('href') === `#${id}`);
  });
};
navLinks.forEach((a) => {
  const id = (a.getAttribute('href') || '').replace('#', '');
  const target = document.getElementById(id);
  if (!target) return;
  ScrollTrigger.create({
    trigger: target,
    start: 'top 55%',
    end: 'bottom 55%',
    onEnter: () => setActiveNav(id),
    onEnterBack: () => setActiveNav(id),
  });
});

// 滚到页底时确保「终」高亮
window.addEventListener('scroll', () => {
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80) {
    setActiveNav('finale');
  }
}, { passive: true });

// 3. 轻量视差与渐入
if (!reducedMotion) {
  const heroImg = document.querySelector('.hero-img');
  if (heroImg) {
    gsap.fromTo(
      heroImg,
      { yPercent: -3 },
      {
        yPercent: 7,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      }
    );
  }

  document.querySelectorAll('.has-bg .bg').forEach((img) => {
    gsap.fromTo(
      img,
      { yPercent: -5 },
      {
        yPercent: 5,
        ease: 'none',
        scrollTrigger: {
          trigger: img.parentElement,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      }
    );
  });

  document.querySelectorAll('.chapter:not(.overlay) .text, .lab').forEach((el) => {
    gsap.from(el, {
      opacity: 0,
      y: 16,
      duration: 0.55,
      ease: 'power2.out',
      clearProps: 'transform,opacity',
      scrollTrigger: {
        trigger: el,
        start: 'top 95%',
        once: true,
      },
    });
  });
}

// 4. 3D 榫卯拆解与组装舞台
const stoolCanvas = document.querySelector('.stool-canvas');
const stoolLoading = document.querySelector('.stool-loading');
const jointPanel = document.querySelector('.joint-panel');
const jointList = document.querySelector('.joint-list');
const jointTitle = document.querySelector('.joint-info h3');
const jointDesc = document.querySelector('.joint-info p');

const DEFAULT_JOINT_TITLE = '点击查看五处关键榫卯';
const DEFAULT_JOINT_DESC = '点击上方榫卯名称，或直接点击 3D 部件查看结构说明。';

function updateJointUI(joint) {
  const buttons = jointList ? Array.from(jointList.querySelectorAll('button')) : [];
  buttons.forEach((btn) => {
    btn.setAttribute('aria-selected', joint && btn.dataset.id === joint.id ? 'true' : 'false');
  });
  if (jointTitle) {
    if (joint) {
      const enEl = document.createElement('i');
      enEl.textContent = joint.en;
      jointTitle.replaceChildren(document.createTextNode(joint.name), enEl);
    } else {
      jointTitle.textContent = DEFAULT_JOINT_TITLE;
    }
  }
  if (jointDesc) {
    jointDesc.textContent = joint ? joint.desc : DEFAULT_JOINT_DESC;
  }
}

let stageViewer = null;
if (stoolCanvas) {
  stageViewer = createStoolViewer(stoolCanvas, {
    interactive: true,
    waxed: false,
    initialExplode: reducedMotion ? 1 : 0,
    autoRotate: false,
    desktopOffsetX: -0.95,
    allowZoom: false,
    onSelectJoint: updateJointUI,
  });

  if (stoolLoading) {
    stoolLoading.classList.add('done');
  }

  if (jointList) {
    JOINTS.forEach((j) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.dataset.id = j.id;
      btn.textContent = j.name;
      btn.setAttribute('aria-selected', 'false');
      btn.addEventListener('click', () => {
        if (!stageViewer) return;
        const current = stageViewer.getSelectedJoint();
        stageViewer.selectJoint(current === j.id ? null : j.id);
      });
      jointList.appendChild(btn);
    });
    updateJointUI(null);
  }

  if (stageViewer && jointPanel) {
    if (reducedMotion) {
      jointPanel.hidden = false;
      jointPanel.classList.remove('hide');
    } else {
      const showPanel = () => {
        jointPanel.hidden = false;
        requestAnimationFrame(() => jointPanel.classList.remove('hide'));
      };
      const hidePanel = () => {
        jointPanel.classList.add('hide');
      };

      const joineryState = { explode: 0 };

      // 陆·榫卯：从完整拆解为 19 个部件
      ScrollTrigger.create({
        trigger: '#joinery',
        start: 'top 65%',
        end: 'bottom 35%',
        scrub: 0.6,
        onUpdate: (self) => {
          joineryState.explode = self.progress;
          stageViewer.setExplode(self.progress);
        },
        onLeaveBack: () => {
          stageViewer.selectJoint(null);
          hidePanel();
        },
      });

      // 陆·探索：保持完全拆解并展示榫卯说明面板
      ScrollTrigger.create({
        trigger: '#joinery-explore',
        start: 'top 60%',
        end: 'bottom 40%',
        onEnter: () => {
          stageViewer.setExplode(1);
          showPanel();
        },
        onEnterBack: () => {
          stageViewer.setExplode(1);
          showPanel();
        },
        onLeave: () => hidePanel(),
        onLeaveBack: () => {
          stageViewer.selectJoint(null);
          hidePanel();
        },
      });

      // 柒·组装：依工序错峰合拢归位
      ScrollTrigger.create({
        trigger: '#assembly',
        start: 'top 75%',
        end: 'center center',
        scrub: 0.6,
        onEnter: () => {
          stageViewer.selectJoint(null);
          hidePanel();
        },
        onUpdate: (self) => {
          stageViewer.setExplode(1 - self.progress);
        },
      });
    }
  }
}

// 5. 终章：上蜡成品 3D 观赏
const finaleCanvas = document.querySelector('.finale-canvas');
if (finaleCanvas) {
  createStoolViewer(finaleCanvas, {
    interactive: true,
    waxed: true,
    initialExplode: 0,
    autoRotate: !reducedMotion,
    desktopOffsetX: 0,
    allowZoom: true,
  });
}

// 6. 三个互动实验台
initSawingLab();
initDryingLab();
initSandingLab();

window.addEventListener('load', () => ScrollTrigger.refresh());
