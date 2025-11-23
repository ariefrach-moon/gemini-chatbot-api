const chatForm = document.getElementById('chat-form');
const userInput = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const newChatBtn = document.getElementById('new-chat');
const viewHistoryBtn = document.getElementById('view-history');

newChatBtn.addEventListener('click', newChat);
viewHistoryBtn.addEventListener('click', viewHistory);

let currentSession = [];
let chatHistories = JSON.parse(localStorage.getItem('chatHistories') || '[]');
let isFirstResponse = true;

function saveCurrentSession() {
    currentSession = Array.from(chatBox.children).map(el => ({
        sender: el.classList.contains('user-message') ? 'user' : 'bot',
        message: el.classList.contains('bot-message') ? el.innerHTML : el.textContent,
        time: new Date().toISOString()
    }));
}

function saveToHistory() {
    if (currentSession.length > 0) {
        chatHistories.push({
            session: currentSession,
            timestamp: new Date().toISOString()
        });
        localStorage.setItem('chatHistories', JSON.stringify(chatHistories));
    }
}

function loadCurrentSession() {
    currentSession.forEach(item => {
        const messageElement = document.createElement('div');
        messageElement.classList.add('chat-message', `${item.sender}-message`);
        if (item.sender === 'bot') {
            messageElement.innerHTML = item.message;
        } else {
            messageElement.textContent = item.message;
        }
        chatBox.appendChild(messageElement);
    });
}

function newChat() {
    saveToHistory();
    chatBox.innerHTML = '';
    currentSession = [];
    isFirstResponse = true;
}

function viewHistory() {
    chatBox.innerHTML = '<h2>Chat History</h2>';
    chatHistories.forEach((hist, index) => {
        const firstUserMessage = hist.session.find(item => item.sender === 'user')?.message || 'No question';
        const title = firstUserMessage.length > 50 ? firstUserMessage.substring(0, 50) + '...' : firstUserMessage;
        const details = document.createElement('details');
        details.classList.add('history-session');
        const summary = document.createElement('summary');
        summary.innerHTML = `<strong>${title}</strong>`;
        details.appendChild(summary);
        const contentDiv = document.createElement('div');
        contentDiv.classList.add('history-content');
        hist.session.forEach(item => {
            const msgDiv = document.createElement('div');
            msgDiv.classList.add('chat-message', `${item.sender}-message`);
            if (item.sender === 'bot') {
                msgDiv.innerHTML = processMarkdown(item.message);
            } else {
                msgDiv.textContent = item.message;
            }
            contentDiv.appendChild(msgDiv);
        });
        details.appendChild(contentDiv);
        chatBox.appendChild(details);
    });
    const backBtn = document.createElement('button');
    backBtn.textContent = 'Back to Chat';
    backBtn.onclick = () => {
        chatBox.innerHTML = '';
        loadCurrentSession();
    };
    chatBox.appendChild(backBtn);
}

// Load current session on page load
window.addEventListener('load', loadCurrentSession);

function processMarkdown(text) {
    const lines = text.split('\n');
    let html = '';
    let inList = false;
    let listType = '';
    let nextNum = 1;

    for (let line of lines) {
        line = line.trim();
        if (line === '') {
            if (inList) {
                html += listType === 'ul' ? '</ul>' : '</ol>';
                inList = false;
                nextNum = 1;
            }
            continue;
        }
        if (line.startsWith('### ')) {
            if (inList) {
                html += listType === 'ul' ? '</ul>' : '</ol>';
                inList = false;
                nextNum = 1;
            }
            let heading = line.substring(4);
            heading = heading.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
            heading = heading.replace(/\*(.*?)\*/g, '<i>$1</i>');
            html += '<strong style="font-size: 1.2em;">' + heading + '</strong><br>';
        } else if (line.startsWith('- ')) {
            if (!inList || listType !== 'ul') {
                if (inList) html += listType === 'ul' ? '</ul>' : '</ol>';
                html += '<ul>';
                listType = 'ul';
                inList = true;
            }
            let item = line.substring(2);
            item = item.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
            item = item.replace(/\*(.*?)\*/g, '<i>$1</i>');
            html += '<li>' + item + '</li>';
        } else if (/^\d+\. /.test(line)) {
            const match = line.match(/^(\d+)\. /);
            const num = parseInt(match[1]);
            if (!inList || listType !== 'ol' || num !== nextNum) {
                if (inList) html += listType === 'ul' ? '</ul>' : '</ol>';
                html += '<ol start="' + num + '">';
                listType = 'ol';
                inList = true;
                nextNum = num;
            }
            let item = line.replace(/^\d+\. /, '');
            item = item.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
            item = item.replace(/\*(.*?)\*/g, '<i>$1</i>');
            html += '<li>' + item + '</li>';
            nextNum++;
        } else {
            if (inList) {
                html += listType === 'ul' ? '</ul>' : '</ol>';
                inList = false;
                nextNum = 1;
            }
            // Handle bold and italic in regular text
            line = line.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
            line = line.replace(/\*(.*?)\*/g, '<i>$1</i>');
            html += line + '<br>';
        }
    }
    if (inList) {
        html += listType === 'ul' ? '</ul>' : '</ol>';
    }
    return html;
}

chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const userMessage = userInput.value.trim();

  if (!userMessage) {
    return;
  }

  // Add user's message to the chat box and session
  addMessage(userMessage, 'user');
  currentSession.push({ sender: 'user', message: userMessage, time: new Date().toISOString() });

  // Clear the input field
  userInput.value = '';

  // Show a temporary "Thinking..." message
  const thinkingMessage = addMessage('', 'bot');
  thinkingMessage.innerHTML = `
    <div class="typing-indicator">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;

  try {
    // Prepare messages for API
    const messages = currentSession.map(item => ({
      role: item.sender === 'user' ? 'user' : 'model',
      content: item.message
    }));

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages,
        isFirst: isFirstResponse,
      }),
    });
    isFirstResponse = false;

    if (!response.ok) {
      throw new Error('Failed to get response from server.');
    }

    const data = await response.json();

    if (data && data.result) {
      // Replace "Thinking..." with the AI's reply
      const processedResult = processMarkdown(data.result);
      thinkingMessage.innerHTML = processedResult;
      // Add bot's response to session
      currentSession.push({ sender: 'bot', message: processedResult, time: new Date().toISOString() });
    } else {
      // Show an error if no result is received
      thinkingMessage.textContent = 'Sorry, no response received.';
    }
  } catch (error) {
    // Show a generic error message
    thinkingMessage.textContent = 'Failed to get response from server.';
    console.error('Error:', error);
  }
});

function addMessage(message, sender) {
  const messageElement = document.createElement('div');
  messageElement.classList.add('chat-message', `${sender}-message`);
  if (sender === 'bot') {
    const time = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'short' });
    messageElement.innerHTML = `<div class="bot-header">Gemini AI - ${time}</div>${message}`;
  } else {
    messageElement.textContent = message;
  }
  chatBox.appendChild(messageElement);
  // Scroll to the bottom of the chat box
  chatBox.scrollTop = chatBox.scrollHeight;
  return messageElement;
}