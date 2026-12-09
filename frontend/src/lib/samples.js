const human = `I started cycling to college in second year, mostly because the bus kept showing up late and I was tired of running into the lab after attendance was already taken. The first week was rough. My legs hurt, I sweated through two shirts, and there's this one hill near the petrol bunk that I still hate.

But somewhere around week three it stopped feeling like a chore? I'd leave fifteen minutes early, stop for tea at the same stall, and actually reach class awake. My roommate thought I'd quit in a month. It's been a year now.

It's not perfect. When it rains I'm basically a wet sock, and once my chain snapped right outside the main gate (in front of everyone, of course). Still, I save around 900 rupees a month and I don't miss the bus at all.`

const ai = `In today's fast-paced academic environment, cycling to college has emerged as a transformative choice for students. Not only does it offer a cost-effective alternative to public transport, but it also plays a crucial role in promoting physical and mental well-being.

Furthermore, regular cycling fosters a sense of discipline and independence. By incorporating physical activity into their daily routine, students can enhance their concentration and navigate the complexities of their academic workload with greater ease. It is important to note that even short rides can significantly improve cardiovascular health.

Additionally, cycling serves as a testament to environmental responsibility. As institutions increasingly embrace sustainability, students who choose bicycles contribute to reducing carbon emissions and fostering a greener campus culture.

In conclusion, cycling to college is a multifaceted decision that empowers students to lead healthier, more sustainable lives. Ultimately, by embracing this simple yet impactful habit, students can unlock a myriad of benefits that extend far beyond the classroom.`

const mixed = `I started cycling to college in second year, mostly because the bus kept showing up late and I was tired of running into the lab after attendance was already taken. The first week was rough, my legs hurt and there's this one hill near the petrol bunk that I still hate.

Honestly I didn't think I'd last. My roommate bet me 200 rupees I'd quit in a month and I'm still waiting for him to pay up.

Furthermore, regular cycling fosters a sense of discipline and independence. By incorporating physical activity into their daily routine, students can enhance their concentration and navigate the complexities of their academic workload with greater ease. It is important to note that even short rides can significantly improve cardiovascular health.

In conclusion, cycling to college is a multifaceted decision that empowers students to lead healthier, more sustainable lives. Ultimately, by embracing this simple yet impactful habit, students can unlock a myriad of benefits that extend far beyond the classroom.`

const reference = `For the lab report last semester I honestly didn't know where to start. The circuit worked on the breadboard but the readings were all over the place, so I ended up redoing the whole thing on a Sunday with my friend Kiran. We figured out the multimeter probe was loose (two hours wasted on that!).

What I learnt is that I rush the setup part. Next time I'll check every connection before I take a single reading, even if it feels slow. Also, I should probably write down values as I go instead of trusting my memory, because by evening I had no idea which reading was which.`

export const SAMPLES = [
  { id: 'human', label: 'Human blog post', text: human },
  { id: 'ai', label: 'AI essay', text: ai },
  { id: 'mixed', label: 'Half AI, half human', text: mixed },
  { id: 'student', label: 'Student vs past work', text: ai, reference },
]
