class PopupController {
  constructor() {
    this.updateInterval = null;
    this.topicsKey = null;
    this.init();
  }

  init() {
    this.setupEventListeners();
    this.setLabel('toggle-widget', 'Mostrar widget');
    this.setLabel('clear-data', 'Limpar Dados');
    this.setLabel('export-csv', 'Baixar CSV');
    this.updateStatus();
    this.startPeriodicUpdates();
  }

  setupEventListeners() {
    document.getElementById('toggle-widget').addEventListener('click', () => {
      this.toggleWidget();
    });

    document.getElementById('clear-data').addEventListener('click', () => {
      this.clearData();
    });

    document.getElementById('export-csv').addEventListener('click', () => {
      this.exportCsv();
    });
  }

  setLabel(id, text) {
    const button = document.getElementById(id);
    button.dataset.label = text;
    if (!button.classList.contains('flashing')) {
      button.querySelector('.btn-text').textContent = text;
    }
  }

  flash(id, text) {
    const button = document.getElementById(id);
    clearTimeout(button.flashTimer);
    button.classList.add('flashing');
    button.querySelector('.btn-text').textContent = text;
    button.style.background = '#4CAF50';

    button.flashTimer = setTimeout(() => {
      button.classList.remove('flashing');
      button.style.background = '';
      button.querySelector('.btn-text').textContent = button.dataset.label;
    }, 1000);
  }

  setActions({ widget = false, csv = false } = {}) {
    document.getElementById('toggle-widget').disabled = !widget;
    document.getElementById('export-csv').disabled = !csv;
  }

  async toggleWidget() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      await chrome.tabs.sendMessage(tab.id, { action: 'toggleWidget' });

      this.flash('toggle-widget', 'Widget alternado!');
      this.updateStatus();
    } catch (error) {
      console.error('Erro ao alternar widget:', error);
      this.showError('Erro ao comunicar com a aba');
    }
  }

  async clearData() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      await chrome.tabs.sendMessage(tab.id, { action: 'clearData' });

      // Reset local stats
      document.getElementById('total-comments').textContent = '0';
      document.getElementById('total-topics').textContent = '0';
      const topicsList = document.getElementById('top-topics-list');
      topicsList.textContent = '';
      const clearedEl = document.createElement('div');
      clearedEl.className = 'no-topics';
      clearedEl.textContent = 'Dados limpos!';
      topicsList.appendChild(clearedEl);
      this.topicsKey = null;

      this.flash('clear-data', 'Dados limpos!');
    } catch (error) {
      console.error('Erro ao limpar dados:', error);
      this.showError('Erro ao limpar dados');
    }
  }

  async exportCsv() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const { topics } = await chrome.tabs.sendMessage(tab.id, { action: 'getExport' });

      const blob = new Blob([PopupLib.buildTopicsCsv(topics)], {
        type: 'text/csv;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = PopupLib.topicsCsvFileName(new Date());
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      this.flash('export-csv', 'CSV baixado!');
    } catch (error) {
      console.error('Erro ao exportar CSV:', error);
      this.showError('Erro ao exportar CSV');
    }
  }

  async updateStatus() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab.url.includes('youtube.com')) {
        this.setStatus('inactive', 'Não está no YouTube');
        this.setActions();
        return;
      }

      // Tenta comunicar com o content script
      try {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'getStatus' });

        if (response) {
          this.updateUI(response);
        } else {
          this.setStatus('inactive', 'Extensão não carregada');
          this.setActions();
        }
      } catch {
        this.setStatus('loading', 'Carregando extensão...');
        this.setActions();
      }
    } catch {
      this.setStatus('error', 'Erro de comunicação');
      this.setActions();
    }
  }

  updateUI(data) {
    if (data.isLive && data.isAnalyzing) {
      this.setStatus('analyzing', 'Analisando live ao vivo');
    } else if (data.isLive) {
      this.setStatus('live', 'Live detectada');
    } else {
      this.setStatus('inactive', 'Aguardando live');
    }

    document.getElementById('total-comments').textContent = data.commentCount || 0;
    document.getElementById('total-topics').textContent = data.topicCount || 0;

    this.updateTimer(data.isAnalyzing ? data.startTime : null);

    const topics = data.topTopics || [];
    this.setActions({ widget: data.isLive, csv: topics.length > 0 });
    this.setLabel('toggle-widget', data.widgetVisible ? 'Esconder widget' : 'Mostrar widget');

    this.updateTopTopics(topics);
  }

  updateTopTopics(topics) {
    const top = topics.slice(0, 5);
    const container = document.getElementById('top-topics-list');
    const key = JSON.stringify(top.map(([label]) => label));
    if (key === this.topicsKey) {
      container.querySelectorAll('.topic-count').forEach((countEl, index) => {
        countEl.textContent = String(top[index][1]);
      });
      return;
    }
    this.topicsKey = key;
    container.textContent = '';

    if (topics.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'no-topics';
      empty.textContent = 'Nenhum tópico ainda...';
      container.appendChild(empty);
      return;
    }

    top.forEach(([label, count], index) => {
      const item = document.createElement('div');
      item.className = 'topic-item';

      const rank = document.createElement('span');
      rank.className = 'topic-rank';
      rank.textContent = `#${index + 1}`;

      const name = document.createElement('span');
      name.className = 'topic-name';
      name.textContent = label;

      const countEl = document.createElement('span');
      countEl.className = 'topic-count';
      countEl.textContent = String(count);

      item.append(rank, name, countEl);
      container.appendChild(item);
    });
  }

  setStatus(type, text) {
    const indicator = document.getElementById('status-indicator');
    const statusText = document.getElementById('status-text');
    const statusDot = indicator.querySelector('.status-dot');

    // Remove classes anteriores
    statusDot.classList.remove('live', 'analyzing');

    switch (type) {
      case 'analyzing':
        statusDot.classList.add('analyzing');
        break;
      case 'live':
        statusDot.classList.add('live');
        break;
      case 'loading':
      case 'inactive':
      case 'error':
      default:
        break;
    }

    if (statusText.textContent !== text) statusText.textContent = text;
  }

  startPeriodicUpdates() {
    // Atualiza status a cada 2 segundos
    this.updateInterval = setInterval(() => {
      this.updateStatus();
    }, 2000);
  }

  updateTimer(startTime) {
    const elapsed = startTime ? Math.floor((Date.now() - startTime) / 1000) : 0;
    const minutes = Math.floor(elapsed / 60);
    const text =
      minutes < 1
        ? `${elapsed}s`
        : minutes < 60
          ? `${minutes}min`
          : `${Math.floor(minutes / 60)}h${minutes % 60}`;
    document.getElementById('analysis-time').textContent = text;
  }

  showError(message) {
    this.topicsKey = null;
    const container = document.getElementById('top-topics-list');
    container.textContent = '';
    const errEl = document.createElement('div');
    errEl.className = 'no-topics';
    errEl.style.color = '#ff6666';
    errEl.textContent = message;
    container.appendChild(errEl);
  }
}

// Inicializa quando o DOM estiver pronto
document.addEventListener('DOMContentLoaded', () => {
  new PopupController();
});

// Adiciona listeners para mensagens do content script
chrome.runtime.onMessage.addListener((request) => {
  if (request.action === 'updatePopup') {
    // Atualiza o popup com novos dados
    console.log('Popup atualizado:', request.data);
  }
});
