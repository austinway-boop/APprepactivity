(function () {
  const messagesEl = document.getElementById("debateMessages");
  const input = document.getElementById("debateInput");
  const sendBtn = document.getElementById("debateSend");
  const statusEl = document.getElementById("debateStatus");
  const voiceToggle = document.getElementById("voiceToggle");
  const textInputRow = document.getElementById("textInputRow");
  const voiceInputRow = document.getElementById("voiceInputRow");
  const micBtn = document.getElementById("micBtn");
  const micLabel = document.getElementById("micLabel");
  const micTranscript = document.getElementById("micTranscript");

  let voiceMode = true;
  let chatHistory = [];
  let isLoading = false;
  let currentAudio = null;
  let recognition = null;
  let isListening = false;
  let bankLocked = false;
  let debateExchanges = 0;

  /* ── Start in voice mode by default ────────── */

  textInputRow.classList.add("hidden");
  voiceInputRow.classList.remove("hidden");
  voiceToggle.classList.add("active");
  statusEl.textContent = "Drag a figure into a tier to begin";

  /* ── Bank locking ──────────────────────────── */

  window.isBankLocked = function () { return bankLocked; };

  function lockBank() {
    bankLocked = true;
    document.getElementById("figureBank").classList.add("bank-locked");
  }

  function unlockBank() {
    bankLocked = false;
    debateExchanges = 0;
    document.getElementById("figureBank").classList.remove("bank-locked");
  }

  /* ── Speech Recognition setup ──────────────── */

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hasSpeech = !!SpeechRecognition;

  let accumulatedTranscript = "";

  if (hasSpeech) {
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.maxAlternatives = 1;

    recognition.onresult = (e) => {
      let finalSoFar = "";
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const transcript = e.results[i][0].transcript;
        if (e.results[i].isFinal) {
          finalSoFar += transcript + " ";
        } else {
          interim += transcript;
        }
      }
      accumulatedTranscript = finalSoFar.trim();
      const display = (accumulatedTranscript + " " + interim).trim();
      micTranscript.textContent = display || "";
    };

    recognition.onerror = (e) => {
      console.error("Speech recognition error:", e.error);
      if (e.error === "not-allowed") {
        micLabel.textContent = "Mic access denied — click to retry";
      } else if (e.error !== "aborted") {
        micLabel.textContent = "Click to speak";
      }
    };

    recognition.onend = () => {
      if (isListening) {
        try { recognition.start(); } catch (e) {}
      }
    };
  }

  let speakResolve = null;

  function interruptAI() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    document.querySelectorAll(".msg-speaking").forEach(el => el.classList.remove("msg-speaking"));
    if (speakResolve) {
      speakResolve();
      speakResolve = null;
    }
    isLoading = false;
    sendBtn.disabled = false;
    statusEl.textContent = voiceMode ? "Voice mode ON" : "Ready";
  }

  function startListening() {
    if (!recognition || isLoading) return;
    interruptAI();
    accumulatedTranscript = "";
    isListening = true;
    micBtn.classList.add("listening");
    micLabel.textContent = "Listening — click to send";
    micTranscript.textContent = "";
    statusEl.textContent = "Listening...";
    try {
      recognition.start();
    } catch (e) {
      isListening = false;
      micBtn.classList.remove("listening");
    }
  }

  function stopListeningAndSend() {
    if (!isListening) return;
    isListening = false;
    micBtn.classList.remove("listening");
    micLabel.textContent = "Click to speak";
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }

    const fullText = (accumulatedTranscript + " " + (micTranscript.textContent || "")).trim();
    accumulatedTranscript = "";
    micTranscript.textContent = "";

    if (fullText) {
      sendVoiceMessage(fullText);
    } else {
      statusEl.textContent = voiceMode ? "Voice mode ON" : "Ready";
    }
  }

  function stopListeningSilent() {
    isListening = false;
    micBtn.classList.remove("listening");
    micLabel.textContent = "Click to speak";
    accumulatedTranscript = "";
    micTranscript.textContent = "";
    if (recognition) {
      try { recognition.stop(); } catch (e) {}
    }
    if (!isLoading) statusEl.textContent = voiceMode ? "Voice mode ON" : "Ready";
  }

  function sendVoiceMessage(text) {
    if (!text || isLoading) return;
    micTranscript.textContent = "";
    addMessage("user", text);
    chatHistory.push({ role: "user", content: text });
    debateExchanges++;
    callAI();
  }

  /* ── Voice mode toggle ─────────────────────── */

  voiceToggle.addEventListener("click", () => {
    voiceMode = !voiceMode;
    voiceToggle.classList.toggle("active", voiceMode);

    if (voiceMode) {
      textInputRow.classList.add("hidden");
      voiceInputRow.classList.remove("hidden");
      statusEl.textContent = "Voice mode ON";
      if (!hasSpeech) {
        micLabel.textContent = "Not supported in this browser";
        micBtn.disabled = true;
      }
    } else {
      textInputRow.classList.remove("hidden");
      voiceInputRow.classList.add("hidden");
      statusEl.textContent = "Ready";
      if (isListening) stopListeningSilent();
    }
  });

  /* ── Mic button ────────────────────────────── */

  micBtn.addEventListener("click", () => {
    if (currentAudio) {
      interruptAI();
      setTimeout(() => startListening(), 100);
      return;
    }
    if (isLoading && !currentAudio) return;
    if (isListening) {
      stopListeningAndSend();
    } else {
      startListening();
    }
  });

  /* ── Text send ─────────────────────────────── */

  sendBtn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  });
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 100) + "px";
  });
  input.addEventListener("focus", () => interruptAI());

  async function send() {
    interruptAI();
    const text = input.value.trim();
    if (!text || isLoading) return;
    addMessage("user", text);
    chatHistory.push({ role: "user", content: text });
    input.value = "";
    input.style.height = "auto";
    debateExchanges++;
    await callAI();
  }

  /* ── Figure dropped into tier (from bank) ──── */

  window.onFigureDropped = function (figureName, tierLabel, fromBank) {
    if (fromBank) {
      lockBank();
      const note = `[The student just dragged ${figureName} from the bank into Tier ${tierLabel}. Give a quick gut reaction and ask why.]`;
      chatHistory.push({ role: "user", content: note });
      statusEl.textContent = "Reacting...";
      callAI();
    }
  };

  /* ── Figure moved between tiers ────────────── */

  window.onFigureMoved = function (figureName, fromTier, toTier) {
    const note = `[The student just moved ${figureName} from Tier ${fromTier} to Tier ${toTier}. React briefly.]`;
    chatHistory.push({ role: "user", content: note });
    callAI();
  };

  /* ── AI call ───────────────────────────────── */

  async function callAI() {
    if (isLoading) return;
    isLoading = true;
    sendBtn.disabled = true;
    statusEl.textContent = "Thinking...";

    const typingEl = showTyping();

    try {
      const rankings = gatherRankings();
      const course = new URLSearchParams(location.search).get("course") || "apush";

      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: chatHistory, rankings, course }),
      });

      const data = await res.json();
      removeTyping(typingEl);

      if (data.error) {
        addMessage("ai", "Hmm, brain freeze. Try again in a sec.");
      } else {
        let reply = data.reply;
        chatHistory.push({ role: "assistant", content: reply });

        const moveMatch = reply.match(/\[MOVE:\s*(.+?)\s*->\s*([SABCDF])\s*\]/i);
        let displayText = reply.replace(/\[MOVE:\s*.+?\s*->\s*[SABCDF]\s*\]/i, "").trim();

        const bubbleEl = addMessage("ai", displayText || reply);

        if (moveMatch) {
          const figureName = moveMatch[1];
          const targetTier = moveMatch[2].toLowerCase();
          setTimeout(() => executeAIMove(figureName, targetTier), 600);
        }

        if (bankLocked) debateExchanges++;
        if (bankLocked && debateExchanges >= 2) {
          unlockBank();
        }

        if (voiceMode) {
          statusEl.textContent = "Speaking...";
          await speakText(displayText || reply, bubbleEl);
        }
      }
    } catch (err) {
      removeTyping(typingEl);
      addMessage("ai", "Something went wrong. Try again.");
    }

    isLoading = false;
    sendBtn.disabled = false;
    statusEl.textContent = voiceMode ? (bankLocked ? "Explain your ranking" : "Voice mode ON") : "Ready";
  }

  /* ── Message rendering ─────────────────────── */

  function addMessage(role, text) {
    const msg = document.createElement("div");
    msg.className = `msg msg-${role === "user" ? "user" : "ai"}`;
    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerHTML = escapeHtml(text).replace(/\n/g, "<br>");
    msg.appendChild(bubble);
    messagesEl.appendChild(msg);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function showTyping() {
    const msg = document.createElement("div");
    msg.className = "msg msg-ai";
    msg.innerHTML = '<div class="typing-indicator"><span></span><span></span><span></span></div>';
    messagesEl.appendChild(msg);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return msg;
  }

  function removeTyping(el) { if (el && el.parentNode) el.remove(); }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function executeAIMove(figureName, targetTier) {
    const allCards = document.querySelectorAll(".figure-card");
    const nameLower = figureName.toLowerCase();
    let card = null;

    for (const c of allCards) {
      const fig = window.FIGURES ? window.FIGURES.find(f => f.id === c.dataset.id) : null;
      if (fig && fig.name.toLowerCase().includes(nameLower)) {
        card = c;
        break;
      }
      const label = c.querySelector(".fig-name");
      if (label && label.textContent.toLowerCase().includes(nameLower)) {
        card = c;
        break;
      }
    }

    const targetZone = document.querySelector(`.tier-drop[data-tier="${targetTier}"]`);
    if (!card || !targetZone) return;
    if (card.parentNode === targetZone) return;

    card.style.transition = "transform 0.3s ease, opacity 0.3s ease";
    card.style.transform = "scale(1.15)";
    card.style.opacity = "0.5";
    card.style.boxShadow = "0 0 12px rgba(220,38,38,0.4)";

    setTimeout(() => {
      targetZone.appendChild(card);
      card.style.transform = "scale(1)";
      card.style.opacity = "1";
      card.style.boxShadow = "";
      setTimeout(() => { card.style.transition = ""; }, 350);
    }, 300);
  }

  function gatherRankings() {
    const results = [];
    document.querySelectorAll(".tier-drop").forEach((zone) => {
      const tierLabel = zone.dataset.tier.toUpperCase();
      zone.querySelectorAll(".figure-card").forEach((card) => {
        const id = card.dataset.id;
        const fig = window.FIGURES ? window.FIGURES.find((f) => f.id === id) : null;
        const name = fig ? fig.name : card.querySelector(".fig-name")?.textContent || id;
        results.push({ name, tier: tierLabel });
      });
    });
    return results;
  }

  /* ── TTS via ElevenLabs ────────────────────── */

  async function speakText(text, bubbleEl) {
    try {
      if (currentAudio) { currentAudio.pause(); currentAudio = null; }
      if (bubbleEl) bubbleEl.classList.add("msg-speaking");

      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      if (!res.ok) throw new Error("TTS failed");

      const arrayBuffer = await res.arrayBuffer();
      const blob = new Blob([arrayBuffer], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);

      const audio = new Audio();
      audio.preload = "auto";
      audio.src = url;
      currentAudio = audio;

      await new Promise((resolve) => {
        speakResolve = resolve;

        function cleanup() {
          URL.revokeObjectURL(url);
          if (bubbleEl) bubbleEl.classList.remove("msg-speaking");
          if (currentAudio === audio) currentAudio = null;
          speakResolve = null;
          resolve();
        }

        audio.addEventListener("ended", cleanup);
        audio.addEventListener("error", cleanup);

        audio.addEventListener("canplaythrough", () => {
          audio.play().catch(cleanup);
        }, { once: true });

        audio.load();
      });
    } catch (err) {
      console.error("TTS playback error:", err);
      if (bubbleEl) bubbleEl.classList.remove("msg-speaking");
      speakResolve = null;
    }
  }
})();
