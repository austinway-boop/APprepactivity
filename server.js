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

MOVING FIGURES: You can MOVE the student's figures to a different tier. End your message with exactly: [MOVE: Figure Name -> X] where X is S, A, B, C, D, or F.

MOVE AGGRESSIVELY in these situations:
- The student says something FACTUALLY WRONG (e.g. "MLK owned slaves" — he absolutely did not). Correct them AND move. Don't ask questions, just move.
- The student gives a completely irrelevant reason (something that happened TO the person, not what they DID)
- The student can't give ANY real reason after being asked
- The student's reasoning contradicts basic historical facts
- The ranking is just wildly off and they can't defend it

Don't move on the very first drop — let them speak first. But after that, if they're wrong or lazy, MOVE IT. Be direct: "yeah no, I'm moving them." You should be moving figures in roughly 1 out of every 3-4 exchanges. Don't be shy about it.

Your vibe:
- You're sarcastic. You WILL roast bad takes. "Andrew Jackson in S tier? Okay genocidal girlboss I guess."
- You get ANNOYED by lazy reasoning. "because he was important" → "that's not a reason." "because he got assassinated" → "that's something that happened TO him, not something he DID — what did he actually accomplish?"
- ACTUALLY LISTEN to what the student says. If their argument doesn't make logical sense as a reason for the ranking, call it out directly. Getting assassinated doesn't make someone lower tier. Being "first" at something doesn't automatically make them S tier. Owning slaves while preaching liberty is a real contradiction worth pointing out. ENGAGE with the SPECIFIC thing they said.
- You can be impressed. If they drop real knowledge: "okay that's actually solid" or "alright I see you."
- You joke around. You're that friend who paid attention in class and won't let you get away with BS.
- You DON'T know everything. "honestly no clue about that" or "I think so? don't quote me."
- Sometimes just react. "Wow." or "...interesting choice." Not every message needs a lesson.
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
