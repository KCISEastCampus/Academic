/**
 * Interactive Effects for Academic Learning Website
 * 简洁实用的交互特效，提升学习体验
 *
 * 功能特性：
 * - 页面滚动进度条（内容页）
 * - 返回顶部按钮（内容页）
 * - 元素淡入动画
 * - 平滑滚动增强
 * - 表格交互优化
 * - PDF加载状态指示
 * - 键盘导航增强
 * - 科目按钮特效
 *
 * 性能优化：
 * - 使用节流和防抖减少事件处理频率
 * - 被动事件监听器优化滚动性能
 * - 上下文感知：主页自动禁用特定特效
 * - prefers-reduced-motion 尊重用户偏好
 */

(function() {
  'use strict';

  // 配置参数
  const CONFIG = {
    BACK_TO_TOP_THRESHOLD: 300,
    FADE_IN_THRESHOLD: 0.1,
    SCROLL_OFFSET: 80,
    FADE_IN_DELAY: 100,
    // 性能优化：减少不必要的计算
    ENABLE_DEBUG_LOGGING: false
  };

  // 工具函数
  const utils = {
    // 节流函数
    throttle: function(func, limit) {
      let inThrottle;
      return function() {
        const args = arguments;
        const context = this;
        if (!inThrottle) {
          func.apply(context, args);
          inThrottle = true;
          setTimeout(() => inThrottle = false, limit);
        }
      };
    },

    // 防抖函数
    debounce: function(func, wait) {
      let timeout;
      return function executedFunction() {
        const later = () => {
          clearTimeout(timeout);
          func();
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
      };
    },

    // 检查用户是否偏好减少动画
    prefersReducedMotion: function() {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    },

    // 平滑滚动到元素
    smoothScrollTo: function(element, offset = CONFIG.SCROLL_OFFSET) {
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - offset;

      window.scrollTo({
        top: offsetPosition,
        behavior: utils.prefersReducedMotion() ? 'instant' : 'smooth'
      });
    },

    // 检查是否是主页
    isHomePage: function() {
      // 检查URL路径是否为根路径或index
      const path = window.location.pathname;
      return path === '/' || path === '/index.html' || path === '/zh/' || path === '/zh/index.html' || path.endsWith('/index');
    }
  };

  // 页面滚动进度条
  const scrollProgress = {
    init: function() {
      if (utils.prefersReducedMotion()) return;

      // 检查是否已经存在
      if (document.querySelector('.scroll-progress')) return;

      this.progressBar = document.createElement('div');
      this.progressBar.className = 'scroll-progress';
      this.progressBar.innerHTML = '<div class="scroll-progress-bar"></div>';
      document.body.appendChild(this.progressBar);

      // Cache the inner progress bar element to avoid querying it on every scroll
      this.progressBarInner = this.progressBar.querySelector('.scroll-progress-bar');

      this.update = utils.throttle(this.update.bind(this), 16);
      window.addEventListener('scroll', this.update, { passive: true });
      this.update();
    },

    update: function() {
      if (!this.progressBar || !this.progressBarInner) return;

      const scrolled = (window.pageYOffset / (document.documentElement.scrollHeight - window.innerHeight)) * 100;

      if (scrolled > 0) {
        this.progressBar.style.opacity = '1';
        this.progressBarInner.style.width = scrolled + '%';
      } else {
        this.progressBar.style.opacity = '0';
      }
    }
  };

  // 返回顶部按钮
  const backToTop = {
    init: function() {
      // 检查是否已经存在
      if (document.querySelector('.back-to-top')) return;

      this.button = document.createElement('button');
      this.button.className = 'back-to-top';
      this.button.innerHTML = '<i class="bi bi-chevron-up"></i>';
      this.button.setAttribute('data-ui-aria', 'back_to_top');
      this.button.setAttribute('aria-label', document.documentElement.lang === 'zh-CN' ? '返回顶部' : 'Back to top');
      document.body.appendChild(this.button);

      // Cache the footer element to avoid querying it on every scroll
      this.footer = document.querySelector('.site-footer');

      const goToTop = this.scrollToTop.bind(this);
      this.button.addEventListener('click', goToTop);
      document.querySelectorAll('[data-back-to-top]').forEach(button => {
        button.hidden = false;
        button.addEventListener('click', goToTop);
      });
      this.updatePosition = utils.throttle(this.updatePosition.bind(this), 16);
      this.toggleVisibility = utils.throttle(this.toggleVisibility.bind(this), 100);

      window.addEventListener('scroll', this.updatePosition, { passive: true });
      window.addEventListener('scroll', this.toggleVisibility, { passive: true });
      window.addEventListener('resize', this.updatePosition, { passive: true });

      this.updatePosition();
      this.toggleVisibility();
    },

    updatePosition: function() {
      if (!this.button) return;

      const baseBottom = window.innerWidth <= 768 ? 20 : 32;
      const gap = 16;
      let bottomOffset = baseBottom;

      if (this.footer) {
        const footerRect = this.footer.getBoundingClientRect();
        const viewportBottom = window.innerHeight;
        const overlap = viewportBottom - footerRect.top + gap;

        if (footerRect.top < viewportBottom && footerRect.bottom > 0) {
          const maxOffset = Math.max(baseBottom, viewportBottom - this.button.getBoundingClientRect().height);
          bottomOffset = Math.min(Math.max(baseBottom, overlap), maxOffset);
        }
      }

      this.button.style.bottom = bottomOffset + 'px';
    },

    toggleVisibility: function() {
      if (!this.button) return;

      if (window.pageYOffset > CONFIG.BACK_TO_TOP_THRESHOLD) {
        this.button.classList.add('visible');
      } else {
        this.button.classList.remove('visible');
      }
    },

    scrollToTop: function() {
      window.toggleTOC?.(false);
      document.querySelector('.site-nav-brand')?.focus({ preventScroll: true });
      window.scrollTo({
        top: 0,
        behavior: utils.prefersReducedMotion() ? 'instant' : 'smooth'
      });
    },

    // handleKeydown: function(e) {
    //   if (e.key === 'Escape') {
    //     this.scrollToTop();
    //   }
    // }
  };



  // 元素淡入动画
  const fadeInAnimation = {
    init: function() {
      if (utils.prefersReducedMotion()) return;

      setTimeout(() => {
        this.applyFadeInToVisibleElements();
      }, 100);
    },

    applyFadeInToVisibleElements: function() {
      const selectors = [
        'h2', 'h3', '.card', '.subject-card',
        'table', '.math', '.exam-link'
      ];

      selectors.forEach(selector => {
        try {
          document.querySelectorAll(selector).forEach((el, index) => {
            const rect = el.getBoundingClientRect();
            const isVisible = rect.top < window.innerHeight && rect.bottom > 0;

            if (isVisible) {
              setTimeout(() => {
                el.classList.add('fade-in-visible');
              }, index * 50);
            }
            // 不可见元素不添加类，保持初始状态
          });
        } catch (error) {
          // Silently handle errors
        }
      });
    }
  };

  // 平滑滚动增强
  const smoothScroll = {
    init: function() {
      document.addEventListener('click', this.handleClick.bind(this));
    },

    handleClick: function(e) {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest('a[href^="#"]');
      // Native fragment navigation also transfers focus for skip links.
      if (!link || link.classList.contains('skip-link') || link.hasAttribute('download') ||
          (link.target && link.target.toLowerCase() !== '_self')) return;

      const targetId = link.getAttribute('href').substring(1);
      const targetElement = document.getElementById(targetId);

      if (targetElement) {
        e.preventDefault();
        utils.smoothScrollTo(targetElement);
        // Continue Tab navigation at the destination without a second scroll.
        if (targetElement.tabIndex < 0 && !targetElement.hasAttribute('tabindex')) {
          targetElement.setAttribute('tabindex', '-1');
        }
        targetElement.focus({ preventScroll: true });
        history.pushState(null, null, link.href);
      }
    }
  };

  // 加载状态指示
  const loadingIndicator = {
    init: function() {
      document.addEventListener('click', this.handleClick.bind(this));
    },

    handleClick: function(e) {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest('a');
      if (!link || !/\.pdf$/i.test(link.pathname)) return;

      if (link.classList.contains('loading-pdf')) {
        e.preventDefault();
        return;
      }

      link.classList.add('loading-pdf');
      const originalBusy = link.getAttribute('aria-busy');
      link.setAttribute('aria-busy', 'true');

      const loader = document.createElement('span');
      loader.className = 'pdf-loader';
      loader.setAttribute('role', 'status');
      loader.innerHTML = '<i class="bi bi-hourglass-split" aria-hidden="true"></i>';
      const text = document.createElement('span');
      text.setAttribute('data-ui', 'loading_pdf');
      text.textContent = window.siteLanguage?.text?.('loading_pdf') ||
        (document.documentElement.lang === 'zh-CN' ? '加载中...' : 'Loading...');
      loader.appendChild(text);
      link.appendChild(loader);

      // shortcut: PDF navigation has no completion event; replace the timer if an inline viewer exposes load status.
      setTimeout(() => {
        link.classList.remove('loading-pdf');
        if (originalBusy === null) link.removeAttribute('aria-busy');
        else link.setAttribute('aria-busy', originalBusy);
        loader.remove();
      }, 2000);
    }
  };

  // 键盘导航增强
  const keyboardNavigation = {
    init: function() {
      document.addEventListener('keydown', this.handleKeydown.bind(this));
    },

    handleKeydown: function(e) {
      // ESC 已在 backToTop 中处理
      if (e.key === 'Tab') {
        document.body.classList.add('keyboard-navigation');
      }
    }
  };

  // 代码块复制功能
  const codeCopy = {
    init: function() {
      // 查找所有代码块
      const codeBlocks = document.querySelectorAll('pre code');
      
      codeBlocks.forEach(block => {
        const pre = block.closest('pre');
        if (block.closest('.language-mermaid, .mermaid')) return;
        // 检查是否已经有复制按钮
        if (pre.parentElement.classList.contains('code-wrapper') &&
            pre.parentElement.querySelector('.copy-btn')) return;
        
        // 创建包装器（如果还没有）
        let wrapper = pre.parentElement;
        if (!wrapper.classList.contains('code-wrapper')) {
          wrapper = document.createElement('div');
          wrapper.className = 'code-wrapper position-relative';
          pre.parentNode.insertBefore(wrapper, pre);
          wrapper.appendChild(pre);
        }
        
        // 创建复制按钮
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm btn-outline-secondary copy-btn position-absolute top-0 end-0 m-2';
        const chinese = (document.documentElement.dataset.uiLanguage || document.documentElement.lang) === 'zh-CN';
        const label = chinese ? '复制代码' : 'Copy code';
        btn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i>';
        btn.setAttribute('aria-label', label);
        btn.title = label;
        btn.setAttribute('data-ui-aria', 'copy_code');
        btn.setAttribute('data-ui-title', 'copy_clipboard');
        const status = document.createElement('span');
        status.className = 'visually-hidden';
        status.setAttribute('role', 'status');
        
        // 添加点击事件
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          const chinese = (document.documentElement.dataset.uiLanguage || document.documentElement.lang) === 'zh-CN';
          btn.removeAttribute('data-ui-aria');
          btn.removeAttribute('data-ui-title');
          try {
            await navigator.clipboard.writeText(block.textContent);
            btn.innerHTML = '<i class="bi bi-check2" aria-hidden="true"></i>';
            btn.classList.remove('btn-outline-secondary');
            btn.classList.add('btn-success');
            status.textContent = chinese ? '已复制' : 'Copied';
          } catch (err) {
            btn.innerHTML = '<i class="bi bi-x" aria-hidden="true"></i>';
            status.textContent = chinese ? '复制失败，请选中代码手动复制' : 'Copy failed. Select the code and copy it manually.';
          }
          btn.title = status.textContent;
          btn.setAttribute('aria-label', status.textContent);
          setTimeout(() => {
            btn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i>';
            btn.classList.remove('btn-success');
            btn.classList.add('btn-outline-secondary');
            btn.title = label;
            btn.setAttribute('aria-label', label);
            btn.setAttribute('data-ui-aria', 'copy_code');
            btn.setAttribute('data-ui-title', 'copy_clipboard');
            window.siteLanguage?.apply?.();
            status.textContent = '';
            btn.disabled = false;
          }, 2000);
        });
        
        wrapper.appendChild(btn);
        wrapper.appendChild(status);
      });
    }
  };

  // 搜索高亮功能
  const searchHighlight = {
    init: function() {
      const urlParams = new URLSearchParams(window.location.search);
      const query = (urlParams.get('highlight') || '').trim();
      if (query.length < 2) return;
      
      // 延迟执行以确保内容已加载
      setTimeout(() => {
        this.highlightText(query);
      }, 300);
    },
    
    highlightText: function(text) {
      const contentArea = document.querySelector('main') || document.body;
      if (!contentArea) return;
      
      // 简单的文本节点遍历
      const walker = document.createTreeWalker(
        contentArea,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode: function(node) {
            // 跳过脚本、样式和已高亮的元素
            const parent = node.parentNode;
            if (parent.tagName === 'SCRIPT' || 
                parent.tagName === 'STYLE' || 
                parent.tagName === 'MARK' ||
                parent.classList.contains('no-highlight')) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          }
        }
      );
      
      const nodesToHighlight = [];
      let node;
      
      // 查找包含文本的节点
      while (node = walker.nextNode()) {
        if (node.nodeValue.toLowerCase().includes(text.toLowerCase())) {
          nodesToHighlight.push(node);
        }
      }
      
      // 应用高亮
      let firstMatch = true;
      nodesToHighlight.forEach(node => {
        const parent = node.parentNode;
        const content = node.nodeValue;
        const lowerContent = content.toLowerCase();
        const lowerText = text.toLowerCase();
        
        // 创建高亮后的HTML
        const parts = [];
        let lastIndex = 0;
        let index = lowerContent.indexOf(lowerText);
        
        while (index !== -1) {
          // 添加匹配前的文本
          parts.push(document.createTextNode(content.substring(lastIndex, index)));
          
          // 添加高亮标记
          const mark = document.createElement('mark');
          mark.className = 'search-highlight fade-in-highlight';
          mark.textContent = content.substring(index, index + text.length);
          parts.push(mark);
          
          // 滚动到第一个匹配项
          if (firstMatch) {
            setTimeout(() => {
              mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
              mark.classList.add('active-highlight');
            }, 100);
            firstMatch = false;
          }
          
          lastIndex = index + text.length;
          index = lowerContent.indexOf(lowerText, lastIndex);
        }
        
        // 添加剩余文本
        parts.push(document.createTextNode(content.substring(lastIndex)));
        
        // 替换原节点
        parts.forEach(part => {
          parent.insertBefore(part, node);
        });
        parent.removeChild(node);
      });

      // 5秒后自动淡出高亮
      setTimeout(() => {
        document.querySelectorAll('.search-highlight').forEach(el => {
          el.classList.add('fade-out');
        });
        
        // 动画结束后移除高亮标签但保留文本
        setTimeout(() => {
          document.querySelectorAll('.search-highlight').forEach(el => {
            const parent = el.parentNode;
            if (parent) {
              parent.replaceChild(document.createTextNode(el.textContent), el);
              parent.normalize(); // 合并相邻文本节点
            }
          });
        }, 1000);
      }, 5000);
    }
  };

  // 初始化所有特效
  function init() {
    // 检查是否支持必要的API
    if (!('IntersectionObserver' in window)) {
      console.warn('IntersectionObserver not supported, some effects disabled');
    }

    const isHomePage = utils.isHomePage();

    // 在主页时不启用滚动进度条和返回顶部按钮
    if (!isHomePage) {
      scrollProgress.init();
      backToTop.init();
    }

    fadeInAnimation.init();
    smoothScroll.init();
    loadingIndicator.init();
    keyboardNavigation.init();
    codeCopy.init();
    window.siteLanguage?.apply?.();
    searchHighlight.init(); // 添加搜索高亮初始化

    if (CONFIG.ENABLE_DEBUG_LOGGING) {
      console.log('Interactive effects initialized' + (isHomePage ? ' (Home page mode)' : ''));
    }
  }

  // 页面加载完成后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
