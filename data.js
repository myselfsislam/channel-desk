// The plan. Days count from 0, so day 0 is "Day 1" on screen.
const PILLARS = {
  speed: "Why it's fast", inside: "How it thinks", trust: "Can you trust it", training: "How it learns",
};
// [pillar, hook, concept, test to run, question for viewers]
const SHORTS = [
  ["speed", "Some AI lets a weaker AI write first", "Speculative decoding", "Done: 2.1 letters per big-model pass instead of 1, same quality", "What should we test next?"],
  ["speed", "Why the first word is the slowest", "Prefill and the KV cache", "Time a small local model with its cache on and off", "Which AI feels slowest to you?"],
  ["trust", "The more it reads, the more it misses?", "Long-context recall", "Hide one fact at different depths and plot how often it is found", "Have you caught an AI skipping part of a file?"],
  ["inside", "Same question, different answer", "Temperature and sampling", "One prompt, 100 runs, at several temperatures", "Would you want an AI that never varies?"],
  ["speed", "Shrink an AI by 75%. What breaks?", "Quantization", "The same questions at 16, 8 and 4 bits", "Would you trade accuracy for an AI on your phone?"],
  ["trust", "One hidden sentence can hijack an AI", "Prompt injection", "A harmless injection against our own toy assistant, then a defence", "Would you let an AI read your inbox?"],
  ["inside", "King minus man plus woman equals?", "Embeddings", "Try the famous example and show where it fails", "What word sum should we try?"],
  ["speed", "Most of this AI is asleep", "Mixture of experts", "Train a tiny one and show which expert wakes for what", "What would you name the experts?"],
  ["training", "Retrain a huge AI with a tiny patch", "LoRA", "Fine-tune a small model and compare the patch size", "What would you teach an AI?"],
  ["training", "Watch an AI suddenly get it", "Grokking", "Modular addition: memorising first, then generalising", "When did something last click for you?"],
  ["trust", "Why AI makes things up", "Calibration", "Ask about real and invented facts, then compare its confidence", "What is the best fake fact an AI told you?"],
  ["training", "What if AI only learns from AI?", "Model collapse", "Retrain a toy model on its own output for ten rounds", "Is the web already full of AI text?"],
  ["trust", "This AI cheated on its exam", "Benchmark contamination", "Train a toy model with and without the test questions", "Do you trust AI leaderboards?"],
  ["trust", "95% accurate still fails most of the time", "Compounding errors in agents", "Simulate 20-step tasks at different per-step accuracy", "What job would you give an AI agent?"],
  ["inside", "AI doesn't see letters", "Tokenization", "Split tricky words with a real tokenizer and count letters", "What word should we feed it?"],
  ["inside", "The same sentence, a different price", "Tokens across languages", "Tokenize one sentence in ten languages and compare the cost", "Which language should we add?"],
  ["inside", "What is the AI looking at?", "Attention", "Draw real attention from a small model, word by word", "Which sentence should we look inside?"],
  ["training", "Teach it with wrong examples", "In-context learning", "Give right and wrong examples and compare the answers", "Did you expect that?"],
  ["trust", "Tell the AI it's wrong. Does it cave?", "Sycophancy", "Push back on correct answers and count how often it flips", "Has an AI ever caved to you?"],
  ["trust", "Let it look things up first", "Retrieval (RAG)", "The same questions with and without the source document", "What documents would you give it?"],
  ["inside", "A secret signature in AI text", "Watermarking", "Watermark a toy model's text, then detect it", "Should all AI text be marked?"],
  ["training", "A small AI that copies a big one", "Distillation", "Train a small model on a bigger one's answers", "Is copying a model fair?"],
  ["training", "Too big, then better again", "Double descent", "Grow a toy model and plot its error on new data", "Does this break your intuition?"],
  ["trust", "Can AI spot AI writing?", "AI-text detectors", "Run a simple detector on old human writing and count false alarms", "Have you been wrongly flagged?"],
];
const LONGS = [
  ["inside", "How one AI answer gets made, start to finish", "Joins Shorts 1, 2 and 4", "Follow a single prompt through every step"],
  ["speed", "How to fit a big AI on a small computer", "Joins Shorts 5 and 8", "The same tasks at several model sizes"],
  ["trust", "Why AI gets things wrong, and how to catch it", "Joins Shorts 3, 6 and 11", "One question set, three kinds of failure"],
  ["training", "We trained a tiny AI from nothing", "Joins Shorts 9, 10 and 12", "A full training run, mistakes included"],
  ["trust", "Can you trust an AI agent with a real job?", "Joins Shorts 13, 14, 19 and 20", "Give a small agent a 20-step job, many times"],
];
const POSTS = [];
SHORTS.forEach(([pillar, hook, concept, test, ask], i) => {
  const week = 1 + Math.floor(i / 2);
  POSTS.push({ id: "s" + (i + 1), n: i + 1, kind: "Short", pillar, hook, concept, test, ask, day: week * 7 + (i % 2 ? 4 : 1), on: ["youtube", "instagram", "x"] });
});
LONGS.forEach(([pillar, hook, concept, test], i) =>
  POSTS.push({ id: "l" + (i + 1), n: i + 1, kind: "Long video", pillar, hook, concept, test, ask: "What did we miss?", day: (3 + i * 2) * 7 + 6, on: ["youtube"] }));

// Work that isn't tied to one video. who: you | claude
const JOBS = [
  ["name", 0, "you", "Choose the channel name", "Search it on YouTube, Instagram and X. Take one that is free on all three, easy to say and easy to spell."],
  ["accounts", 0, "you", "Create the three accounts", "Use the same handle, picture and one-line bio everywhere. Make Instagram a professional account and link it to a Facebook Page. Turn on two-step sign-in."],
  ["watch1", 1, "you", "Watch episode 1 with sound on your phone", "Note anything dull, unclear or badly spoken."],
  ["brand", 1, "claude", "Make the profile picture, banner and bios", "Our channel name is [name]. Make a profile picture, a YouTube banner and a bio for each platform, in the same style as episode 1."],
  ["yt", 2, "you", "Connect YouTube to the studio", "Follow the YouTube steps in the studio's README."],
  ["ig", 3, "you", "Connect Instagram to the studio", "Follow the Instagram steps in the README. If the set-up drags on, upload by hand for now."],
  ["x", 3, "you", "Connect X to the studio", "Follow the X steps in the README. Buy credit only after the sign-in works."],
  ["list", 4, "you", "Start an email list", "Pick any provider with a free plan. Put the sign-up link in all three bios. You own this audience, whatever the platforms do."],
  ["longfmt", 4, "claude", "Build the long-video format", "Add an 8-12 minute widescreen format to the studio, so we can make the long videos in the plan."],
  ["testpost", 5, "you", "Do a private test upload", "Publish episode 1 to YouTube only. It arrives as private. Check the picture, sound and captions on your phone."],
  ["rules", 6, "you", "Read YouTube's monetization policy once", "Every video needs its own idea, drawings and test. Templated AI videos can't earn."],
  ["partners", 20, "you", "List 10 tools you would honestly recommend", "Check which have affiliate programmes. Only link what you use, and say clearly that the link pays you."],
  ["rev1", 34, "claude", "Review the first eight Shorts", "Here is my dashboard backup and my YouTube Studio numbers. Which topics and openings worked best, and what should we change?"],
  ["pack", 41, "claude", "Package the experiments as a paid lab pack", "Turn our episode experiments into a lab pack people can run themselves, with a short guide. Draft a sales page too."],
  ["packlive", 48, "you", "Put the lab pack on sale", "Set the price, test the checkout yourself, then link it from your bios, descriptions and email list."],
  ["kit", 55, "claude", "Write the sponsor one-pager", "Here are my latest channel numbers. Write a one-page media kit and a short pitch email for AI tool companies."],
  ["pitch", 62, "you", "Pitch 10 small AI companies", "Send the one-pager. Offer one clearly labelled sponsored segment. Turn down anything you wouldn't use."],
  ["rev2", 62, "claude", "Review weeks 6 to 9", "Here is my dashboard backup. Compare every video so far. What should we make more of, and what should we drop?"],
  ["fund", 69, "you", "Check if you can switch on fan funding", "YouTube Studio, Earn. It needs 500 subscribers, plus 3,000 watch hours in a year or 3M Shorts views in 90 days."],
  ["next", 83, "claude", "Plan the next 90 days", "Here is my dashboard backup. Plan the next 90 days from what worked, and update the dashboard."],
  ["close", 89, "you", "Review the 90 days", "Did one topic clearly beat the rest? Has anyone paid you? Decide whether to push on, change the format or stop."],
];
for (let w = 1; w < 13; w++) JOBS.push(["num" + w, w * 7, "you", "Record this week's numbers", "Open the Money page. It takes the figures from YouTube Studio's Earn page."]);

const PHASES = [
  { name: "Set up", from: 0, to: 6, aim: "Accounts open, studio connected, one private test upload done.", rule: "Don't post publicly until you've watched the test upload on a phone." },
  { name: "Find the hook", from: 7, to: 34, aim: "Eight Shorts and the first long video. Learn which openings keep people watching.", rule: "Compare each video with your own average. Other channels' numbers won't help yet." },
  { name: "Double down", from: 35, to: 62, aim: "Swap the two weakest topic types for more of the two strongest. Put the lab pack on sale.", rule: "If a long video holds people better than the Shorts do, move effort to long videos. They earn the watch hours." },
  { name: "Earn", from: 63, to: 89, aim: "First sale or sponsor, and steady progress to 500 subscribers.", rule: "Ad money is unlikely inside 90 days. Judge this stage on sales, sponsors and watch hours." },
];
const INCOME = [
  ["Affiliate links", "Day 21", "Only tools you use, always labelled as paid links."],
  ["Your own lab pack", "Day 49", "The experiments behind the videos, ready to run. No platform can switch it off."],
  ["Sponsors", "Day 63", "One labelled segment per video. Small AI companies first."],
  ["YouTube fan funding", "500 subscribers", "Plus 3,000 watch hours in a year, or 3M Shorts views in 90 days."],
  ["YouTube ads", "1,000 subscribers", "Plus 8,000 watch hours in a year, or 20M Shorts views in 90 days, if you apply from 1 February 2027."],
  ["X rewards", "Check on X", "The old revenue sharing has closed. Read the Original Content Rewards rules while signed in."],
];
const TARGETS = [
  { name: "Fan funding", subs: 500, hours: 3000, shorts: 3e6 },
  { name: "Ad income", subs: 1000, hours: 8000, shorts: 20e6 },
];
const PLATFORMS = { youtube: "YouTube", instagram: "Instagram", x: "X" };
