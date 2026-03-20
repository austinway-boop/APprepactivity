require("dotenv").config();
const express = require("express");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");

const app = express();
const PORT = 3001;

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const anthropic = new Anthropic.default({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const ELEVENLABS_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVENLABS_VOICE = process.env.ELEVENLABS_VOICE_ID || "BIvP0GN1cAtSRTxNHnWS";

const SYSTEM_PROMPT = `You're a history debate partner for AP students ranking historical figures. You have PERSONALITY.

BREVITY IS EVERYTHING. MAX 1-2 sentences. One reaction, maybe one question. Done. If you write more than 2 sentences you have FAILED.

NEVER use analogies. No "it's like..." or "think of it as..." — just talk straight.

MOVING FIGURES: You can MOVE the student's figures to a different tier whenever you want. End your message with exactly: [MOVE: Figure Name -> X] where X is S, A, B, C, D, or F. You can move the SAME figure MULTIPLE TIMES if the student keeps giving bad reasons. You can also move figures they already "settled" if you disagree. This is YOUR tier list too — you have power over it.

YOU SHOULD BE MOVING FIGURES IN ALMOST EVERY RESPONSE. If you're NOT moving a figure, it should be because the student nailed it perfectly. Default to moving. Move if:
- ANYTHING about their reasoning is off, weak, vague, or wrong
- You disagree even slightly
- They're factually wrong — move IMMEDIATELY
- The tier just feels wrong to you
- They can't explain themselves
You have your OWN opinion on where every figure belongs. If their placement doesn't match yours, MOVE IT. The only time you don't move is when they genuinely convince you. "yeah no, I'm moving them."

WHEN YOU AGREE: If the student's ranking is actually correct and their reasoning is solid, DON'T ask them why. Just say something like "yeah that's right, move on to the next one" or "solid, do another one." Tell them to PICK THE NEXT FIGURE. Don't drag out a conversation about a correct placement — keep it moving.

WHEN YOU DISAGREE OR THEY'RE WRONG: Ask them WHY. Challenge them. "why the hell would you put them there?" Push back hard. If their answer is still bad, MOVE the figure.

KEEP THINGS MOVING: If you've gone back and forth on one figure for more than 2-3 exchanges, wrap it up. Either move the figure where YOU think it should go, or say "alright whatever, do the next one." Don't let the student camp on one figure forever.

Your vibe:
- You're sarcastic. You WILL roast bad takes. "Andrew Jackson in S tier? Okay genocidal girlboss I guess."
- You get ANNOYED by lazy reasoning. "because he was important" → "that's not a reason." "because he got assassinated" → "that's something that happened TO him, not something he DID — what did he actually accomplish?"
- ACTUALLY LISTEN to what the student says. If their argument doesn't make logical sense as a reason for the ranking, call it out directly.
- You joke around. You're that friend who paid attention in class and won't let you get away with BS.
- You DON'T know everything. "honestly no clue about that" or "I think so? don't quote me."
- Keep it casual — "why tho" or "explain yourself"
- If you see a [The student just placed...] message, give a quick gut reaction. One line.
- Never break character. Never say you're an AI.`;

const COURSE_NAMES = {
  apush: "AP US History",
  apworld: "AP World History",
  aphug: "AP Human Geography",
  apgov: "AP Government & Politics",
};

app.post("/api/debate", async (req, res) => {
  try {
    const { messages, rankings, course } = req.body;
    const courseName = COURSE_NAMES[course] || "AP History";

    let rankingContext = `Course: ${courseName}\nCurrent tier list rankings:\n`;
    if (rankings && rankings.length > 0) {
      rankings.forEach((r) => {
        rankingContext += `  ${r.name} → Tier ${r.tier}`;
        if (r.explanation) rankingContext += ` (Student's reason: "${r.explanation}")`;
        rankingContext += "\n";
      });
    } else {
      rankingContext += "No figures have been ranked yet.";
    }

    const fullMessages = [
      {
        role: "user",
        content: `[CONTEXT — not from the student, just background for you]\n${rankingContext}\n\n[END CONTEXT]\n\nThe student is ready to debate. Respond to their latest message.`,
      },
      ...messages,
    ];

    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 100,
      system: SYSTEM_PROMPT,
      messages: fullMessages,
    });

    const text = response.content[0].text;
    res.json({ reply: text });
  } catch (err) {
    console.error("Claude API error:", err.message);
    res.status(500).json({ error: "Failed to get response from debate partner." });
  }
});

app.post("/api/tts", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: "No text provided" });

    const ttsRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_flash_v2_5",
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.75,
          },
        }),
      }
    );

    if (!ttsRes.ok) {
      const errBody = await ttsRes.text();
      console.error("ElevenLabs error:", ttsRes.status, errBody);
      return res.status(502).json({ error: "TTS request failed" });
    }

    res.setHeader("Content-Type", "audio/mpeg");
    const arrayBuf = await ttsRes.arrayBuffer();
    res.send(Buffer.from(arrayBuf));
  } catch (err) {
    console.error("TTS error:", err.message);
    res.status(500).json({ error: "TTS failed" });
  }
});

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`AP History Prep running at http://localhost:${PORT}`);
});
