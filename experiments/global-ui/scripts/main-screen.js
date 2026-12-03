// Rust-like Survival Game - Main Screen Prototype
// JS for the global UI prototype

document.addEventListener('DOMContentLoaded', () => {
  // Element references
  const startGameBtn = document.getElementById('startGameBtn');
  const modeSelection = document.getElementById('modeSelection');
  const singleplayerBtn = document.getElementById('singleplayerBtn');
  const multiplayerBtn = document.getElementById('multiplayerBtn');
  const serverBrowser = document.getElementById('serverBrowser');
  const serverList = document.getElementById('serverList');
  const serverSearch = document.getElementById('serverSearch');
  const modeSelectionBtns = document.querySelectorAll('.mode-btn');
  const connectBtns = document.querySelectorAll('.connect-btn');
  const profileBtn = document.querySelector('.view-profile-btn');
  const openSettingsBtn = document.querySelector('.open-settings-btn');
  const openCommunityBtn = document.querySelector('.open-community-btn');
  const openFeedbackBtn = document.querySelector('.open-feedback-btn');
  const closeModals = document.querySelectorAll('.modal-close, .close-modal');
  const settingsTabs = document.querySelectorAll('.settings-tab');
  const settingsPanels = document.querySelectorAll('.settings-panel');
  const feedbackTextarea = document.querySelector('.feedback-modal textarea');

  // Show mode selection modal
  if (startGameBtn) {
    startGameBtn.addEventListener('click', () => {
      modeSelection.hidden = false;
    });
  }

  // Mode selection
  modeSelectionBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.id; // 'singleplayerBtn' or 'multiplayerBtn'
      console.log(`Mode selected: ${mode}`);
      modeSelection.hidden = true;
      
      if (mode === 'multiplayerBtn') {
        serverBrowser.hidden = false;
        loadServers();
      } else {
        // Singleplayer - start game
        console.log('Starting singleplayer...');
        // TODO: integrate with game server
      }
    });
  });

  // Load sample servers
  function loadServers() {
    const sampleServers = [
      { name: 'Rust Base #1', players: '5/20', map: 'The Wilds', ping: '34ms', status: 'Online', official: false },
      { name: 'Official Survival', players: '15/50', map: 'Coast', ping: '12ms', status: 'Online', official: true },
      { name: 'Community Outpost', players: '3/10', map: 'Forest', ping: '67ms', status: 'Online', official: false },
      { name: 'Hardcore #3', players: '1/8', map: 'The Scorch', ping: '89ms', status: 'Full', official: false },
    ];

    serverList.innerHTML = '';
    
    if (sampleServers.length === 0) {
      serverList.innerHTML = '<p class="no-servers">No servers found</p>';
      return;
    }

    sampleServers.forEach(server => {
      const isOfficial = server.official;
      const div = document.createElement('div');
      div.className = 'server-item';
      div.innerHTML = `
        <span>
          <strong>${server.name}</strong><br>
          <span>${server.players} • ${server.map}</span>
        </span>
        <span style="color: var(--text-secondary); font-size: 11px;">${server.ping}</span>
        <button class="connect-btn" data-server="${server.name}">Connect</button>
      `;
      
      const connectBtn = div.querySelector('.connect-btn');
      connectBtn.addEventListener('click', () => {
        console.log(`Connecting to: ${server.name}`);
        serverDetails.hidden = false;
        updateServerDetails(server);
      });
      
      // Highlight official servers
      if (isOfficial) {
        div.style.borderLeft = `3px solid var(--primary-color)`;
      }
      
      serverList.appendChild(div);
    });
  }

  // Show server details modal
  function updateServerDetails(server) {
    const serverName = document.querySelector('.server-details .server-name');
    if (serverName) {
      serverName.textContent = server.name;
    }
  }

  // Connect button handlers
  connectBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const serverName = btn.getAttribute('data-server');
      console.log(`Connecting to server: ${serverName}`);
      // TODO: connect to selected server
    });
  });

  // Open/close modals
  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.hidden = false;
    }
  }

  function closeAllModals() {
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => {
      modal.hidden = true;
    });
  }

  // Profile button
  if (profileBtn) {
    profileBtn.addEventListener('click', () => {
      openModal('profileModal');
    });
  }

  // Settings button
  if (openSettingsBtn) {
    openSettingsBtn.addEventListener('click', () => {
      openModal('settingsModal');
    });
  }

  // Community button
  if (openCommunityBtn) {
    openCommunityBtn.addEventListener('click', () => {
      openModal('feedbackModal'); // Using feedback modal as community link placeholder
    });
  }

  // Feedback button
  if (openFeedbackBtn) {
    openFeedbackBtn.addEventListener('click', () => {
      openModal('feedbackModal');
    });
  }

  // Close all modals on close button click
  closeModals.forEach(btn => {
    btn.addEventListener('click', () => {
      closeAllModals();
    });
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.hidden = true;
      }
    });
  });

  // Settings tabs
  settingsTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      // Remove active from all tabs
      settingsTabs.forEach(t => t.classList.remove('active'));
      // Add active to clicked tab
      tab.classList.add('active');
      
      // Hide all panels, show the selected one
      settingsPanels.forEach(panel => panel.classList.remove('active'));
      const panelId = tab.getAttribute('data-tab') + 'Panel';
      const panel = document.getElementById(panelId);
      if (panel) {
        panel.classList.add('active');
      }
    });
  });

  // Close modal on escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
    }
  });

  // Initialize: hide all modals initially
  closeAllModals();
});