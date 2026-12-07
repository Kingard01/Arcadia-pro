// Planet Explorer — ARCADIA kids zone. Science & geography expedition across a stylised world + solar system.
(() => {
  'use strict';
  const TOPICS = {
    animals: ['🐾', 'Animals', '#22c55e'], space: ['🪐', 'Space', '#7c5cff'], world: ['🗺️', 'Countries', '#ff8a1a'], water: ['💧', 'Water & Weather', '#1fa2ff'],
    plants: ['🌱', 'Plants', '#16a34a'], body: ['🫀', 'Human Body', '#ff4d6d'], forces: ['🧲', 'Magnets & Forces', '#e5484d'], compare: ['⚖️', 'Compare It', '#d97706']
  };
  const TKEYS = Object.keys(TOPICS);
  // [topic, band(0 = age 5+, 1 = 8+, 2 = 11+), statement, answer, fact]
  const TF = [
    ['water', 0, 'Water can be a solid, a liquid and a gas.', true, 'Ice is solid water, rain is liquid water, and water vapour is a gas.'],
    ['water', 0, 'Clouds are made of tiny drops of water or ice.', true, 'Billions of tiny droplets float together to make one cloud.'],
    ['water', 0, 'Ice floats on water.', true, 'Water expands when it freezes, so ice is lighter than the same amount of liquid water.'],
    ['water', 0, 'A rainbow can appear when sunlight shines through raindrops.', true, 'Raindrops split white sunlight into all of its colours.'],
    ['water', 1, 'When water evaporates, it turns into a gas called water vapour.', true, "The Sun's heat makes water from seas and lakes evaporate into the air."],
    ['water', 1, 'Most of the water on Earth is fresh water we can drink.', false, "About 97% of Earth's water is salty ocean water."],
    ['water', 1, 'Water boils at 100 °C at sea level.', true, 'High up on mountains, water boils at a lower temperature because the air pressure is lower.'],
    ['water', 2, 'Rain, snow, sleet and hail are all kinds of precipitation.', true, 'Precipitation is any water that falls from clouds to the ground.'],
    ['water', 2, 'Lightning is hotter than the surface of the Sun.', true, "Lightning can heat the air to about 27,000 °C — around five times hotter than the Sun's surface."],
    ['plants', 0, 'Plants make their own food using sunlight.', true, 'This is called photosynthesis.'],
    ['plants', 0, 'Roots take in water from the soil.', true, 'Roots also hold the plant firmly in the ground.'],
    ['plants', 0, 'Bees help flowers make seeds by carrying pollen.', true, 'Moving pollen from flower to flower is called pollination.'],
    ['plants', 1, 'In photosynthesis, plants take in oxygen and give out carbon dioxide.', false, 'It is the other way round: plants take in carbon dioxide and give out oxygen.'],
    ['plants', 1, 'Leaves are green because of chlorophyll.', true, 'Chlorophyll is a green substance that captures energy from light.'],
    ['plants', 1, 'A tomato is a fruit.', true, 'Scientists call it a fruit because it grows from a flower and has seeds inside.'],
    ['plants', 2, 'Every plant grows from a seed.', false, 'Ferns and mosses grow from tiny spores instead of seeds.'],
    ['plants', 2, "A cactus's spines are special leaves that help it save water.", true, 'Thin spines lose much less water than wide leaves, and they keep thirsty animals away.'],
    ['body', 0, 'Your heart is a muscle.', true, 'It pumps blood around your body all day and all night.'],
    ['body', 0, 'Your lungs help you breathe.', true, 'Your lungs take oxygen from the air you breathe in.'],
    ['body', 0, 'People have five main senses.', true, 'Sight, hearing, smell, taste and touch all send messages to your brain.'],
    ['body', 1, 'An adult has 206 bones.', true, 'Babies are born with around 300 bones, and some join together as they grow.'],
    ['body', 1, 'Skin is the largest organ of the human body.', true, 'Skin protects you, helps keep you warm and lets you feel touch.'],
    ['body', 1, 'Your stomach uses acid to help digest food.', true, 'Stomach acid and muscles break food down into a mushy mix.'],
    ['body', 2, 'The smallest bone in your body is in your ear.', true, 'The stirrup bone in your middle ear is only about 3 mm long.'],
    ['body', 2, 'Tooth enamel is the hardest substance in the human body.', true, 'Enamel is even harder than bone. Brushing helps keep it strong!'],
    ['forces', 0, 'Magnets attract things made of iron.', true, 'Steel contains iron, so magnets stick to many fridge doors.'],
    ['forces', 0, 'Magnets stick to wood.', false, 'Magnets do not attract wood, plastic or glass.'],
    ['forces', 0, 'Gravity pulls things down towards the ground.', true, 'Gravity is why a ball you drop falls down, not up.'],
    ['forces', 1, 'Magnets attract all metals.', false, 'Magnets do not pull on aluminium, copper or gold. They attract iron, nickel and cobalt.'],
    ['forces', 1, 'Two north poles of magnets push each other away.', true, 'Like poles repel and opposite poles attract.'],
    ['forces', 1, 'Friction helps your shoes grip the ground.', true, 'Without friction, walking would feel like slipping on ice.'],
    ['forces', 2, 'Earth behaves like a giant magnet.', true, 'That is why a compass needle points north.'],
    ['forces', 2, 'With no air, a hammer and a feather fall at the same speed.', true, 'An astronaut tried it on the Moon in 1971 and they landed at the same time!'],
    ['space', 0, 'The Sun is a star.', true, 'The Sun is the closest star to Earth.'],
    ['space', 0, 'The Moon makes its own light.', false, 'The Moon shines because it reflects light from the Sun.'],
    ['space', 0, 'Mars is called the Red Planet.', true, 'Mars looks red because its dust is full of rusty iron.'],
    ['space', 0, 'Earth travels around the Sun.', true, 'One trip around the Sun takes about 365 days — one year.'],
    ['space', 1, 'Jupiter is the biggest planet in our solar system.', true, 'More than 1,300 Earths could fit inside Jupiter.'],
    ['space', 1, 'Venus is the hottest planet.', true, 'Its thick clouds trap heat, so Venus is hotter than Mercury even though Mercury is closer to the Sun.'],
    ['space', 1, 'Saturn is the only planet with rings.', false, "Jupiter, Uranus and Neptune have rings too — Saturn's are just the brightest."],
    ['space', 2, 'Sound cannot travel through empty space.', true, 'Sound needs something like air or water to travel through, and space is almost empty.'],
    ['space', 2, 'Stars twinkle because they switch on and off.', false, "Stars seem to twinkle because Earth's moving air bends their light."],
    ['space', 2, 'Pluto is now called a dwarf planet.', true, 'Scientists reclassified Pluto as a dwarf planet in 2006.'],
    ['animals', 0, 'A whale is a fish.', false, 'Whales are mammals: they breathe air and feed their babies milk.'],
    ['animals', 0, 'Penguins can fly through the air.', false, "Penguins can't fly, but they are amazing swimmers."],
    ['animals', 0, 'Frogs start their lives as tadpoles.', true, 'Tadpoles live in water and breathe with gills before they grow legs.'],
    ['animals', 1, 'Spiders are insects.', false, 'Spiders have 8 legs and are arachnids. Insects have 6 legs.'],
    ['animals', 1, 'Bats are mammals.', true, 'Bats are the only mammals that can really fly.'],
    ['animals', 2, 'An octopus has three hearts.', true, 'Two hearts pump blood to the gills and one pumps it around the body.'],
    ['animals', 2, 'Camels store water in their humps.', false, 'A camel’s hump stores fat, which it can use for energy.'],
    ['animals', 2, 'Butterflies can taste with their feet.', true, 'Taste sensors on their feet help them find the right plants to lay eggs on.'],
    ['animals', 2, 'Sharks have skeletons made of bone.', false, "A shark's skeleton is made of cartilage — the same bendy stuff as your ears."]
  ];
  // [topic, band, question, [correct, ...wrong], fact, emoji]
  const MC = [
    ['space', 0, 'Which planet do we live on?', ['Earth', 'Mars', 'Venus'], 'Earth is the only planet where we know life exists.', '🌍'],
    ['space', 1, 'Which planet is closest to the Sun?', ['Mercury', 'Venus', 'Earth', 'Mars'], 'Mercury is also the smallest planet.', '☀️'],
    ['space', 1, 'How many planets are in our solar system?', ['8', '7', '9', '10'], 'The 8 planets are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune.', '🪐'],
    ['space', 2, 'What is a group of stars that makes a picture in the sky?', ['A constellation', 'A comet', 'An asteroid'], 'Orion the Hunter is one of the easiest constellations to spot.', '✨'],
    ['space', 2, 'Which planet spins tipped over on its side?', ['Uranus', 'Mars', 'Jupiter'], 'Uranus is tilted so far that it rolls around the Sun like a ball.', '🔵'],
    ['space', 2, 'Who was the first person to walk on the Moon?', ['Neil Armstrong', 'Yuri Gagarin', 'Isaac Newton'], 'Neil Armstrong stepped onto the Moon in 1969. Yuri Gagarin was the first person in space, in 1961.', '🌕'],
    ['water', 0, 'What falls from rain clouds?', ['Water drops', 'Sand', 'Leaves'], 'Rain helps plants grow and fills rivers and lakes.', '🌧️'],
    ['water', 1, 'What gives the water cycle its energy?', ['The Sun', 'The Moon', 'Volcanoes'], 'The Sun heats water so it evaporates and rises into the sky.', '☀️'],
    ['water', 2, 'Water vapour cooling to make clouds is called…', ['Condensation', 'Evaporation', 'Melting'], 'You can see condensation when your breath fogs up a cold window.', '☁️'],
    ['plants', 0, 'What do plants need to grow?', ['Light, water & air', 'Sweets', 'Darkness only'], 'Most plants also take nutrients from the soil.', '🌻'],
    ['plants', 1, 'Which part of a plant makes seeds?', ['The flower', 'The root', 'The stem'], 'After pollination, a flower makes seeds, often inside a fruit.', '🌸'],
    ['plants', 1, 'Which gas do plants give out that we breathe?', ['Oxygen', 'Carbon dioxide', 'Helium'], 'Ocean plants and algae make a big share of the oxygen we breathe too.', '🍃'],
    ['plants', 2, 'Which are the tallest trees in the world?', ['Coast redwoods', 'Palm trees', 'Apple trees'], 'The tallest known coast redwood, called Hyperion, is about 116 m tall.', '🌲'],
    ['body', 0, 'Which organ pumps blood around your body?', ['Heart', 'Lungs', 'Stomach'], 'Your heart beats about 100,000 times every day.', '❤️'],
    ['body', 0, 'Which sense do you use your nose for?', ['Smell', 'Hearing', 'Taste'], 'Smell and taste work together — food tastes bland when your nose is blocked!', '👃'],
    ['body', 1, 'Which bones protect your brain?', ['Your skull', 'Your ribs', 'Your kneecaps'], 'Your skull is made of several bones tightly joined together.', '🧠'],
    ['body', 2, 'Which blood cells fight germs?', ['White blood cells', 'Red blood cells', 'Platelets'], 'Red blood cells carry oxygen, and platelets help stop bleeding.', '🩸'],
    ['forces', 0, 'Which of these will a magnet pick up?', ['An iron nail', 'A plastic spoon', 'A wooden block'], 'Iron and steel are magnetic.', '🧲'],
    ['forces', 1, 'Which force slows down a box sliding across the floor?', ['Friction', 'Magnetism', 'Electricity'], 'Rough surfaces make more friction than smooth ones.', '📦'],
    ['forces', 1, 'Which way does a compass needle point?', ['North', 'East', 'At the Moon'], 'Explorers have used compasses to find their way for hundreds of years.', '🧭'],
    ['animals', 0, 'What does a caterpillar turn into?', ['A butterfly or moth', 'A spider', 'A bird'], 'Inside its chrysalis, a caterpillar completely changes shape.', '🐛'],
    ['animals', 1, 'Which of these animals is a mammal?', ['Dolphin', 'Shark', 'Goldfish'], 'Dolphins breathe air and feed their babies milk.', '🐬'],
    ['animals', 1, 'What is the largest animal ever known?', ['Blue whale', 'African elephant', 'T. rex'], 'Blue whales can grow to about 30 m long — bigger than any dinosaur.', '🐋'],
    ['animals', 1, 'Which animal is the fastest on land?', ['Cheetah', 'Lion', 'Horse'], 'A cheetah can sprint at around 100 km/h for short bursts.', '🐆'],
    ['animals', 2, 'What do we call animals that eat only plants?', ['Herbivores', 'Carnivores', 'Omnivores'], 'Carnivores eat meat, and omnivores eat both plants and meat.', '🦒'],
    ['world', 0, 'How many continents are there?', ['7', '5', '10'], 'The 7 continents are Africa, Antarctica, Asia, Australia/Oceania, Europe, North America and South America.', '🌍'],
    ['world', 0, 'Which is the coldest continent?', ['Antarctica', 'Africa', 'Europe'], 'Most of Antarctica is covered by a thick sheet of ice.', '🧊'],
    ['world', 1, 'Which is the largest ocean?', ['Pacific', 'Atlantic', 'Indian'], 'The Pacific Ocean is bigger than all of the land on Earth put together.', '🌊'],
    ['world', 2, 'What is the longest river in Africa?', ['The Nile', 'The Amazon', 'The Thames'], 'The Nile flows north through many countries before reaching the Mediterranean Sea.', '🏞️'],
    ['world', 2, 'Which is the largest hot desert?', ['The Sahara', 'The Gobi', 'The Kalahari'], 'The Sahara is the biggest HOT desert — but cold Antarctica counts as the biggest desert of all!', '🏜️'],
    ['world', 2, 'Mount Everest, the highest mountain, is on which continent?', ['Asia', 'Europe', 'Africa'], 'Everest sits on the border of Nepal and China and is about 8,849 m tall.', '🏔️'],
    ['compare', 2, 'Which is heavier: 1 kg of feathers or 1 kg of rocks?', ['They weigh the same', 'The rocks', 'The feathers'], 'A kilogram is a kilogram! The feathers just take up much more space.', '🪶']
  ];
  // compare: [band, question, [emoji, name] (correct), [emoji, name], fact]
  const CMP = [
    [0, 'Which is heavier?', ['🐘', 'Elephant'], ['🐭', 'Mouse'], 'An adult African elephant can weigh about 6,000 kg!'],
    [0, 'Which is heavier?', ['🎳', 'Bowling ball'], ['🎈', 'Balloon'], 'A balloon is filled with air or light gas, so it weighs very little.'],
    [0, 'Which is hotter?', ['☀️', 'The Sun'], ['🔥', 'A campfire'], "The Sun's surface is about 5,500 °C."],
    [0, 'Which is colder?', ['🧊', 'Antarctica'], ['🏜️', 'Sahara Desert'], 'The coldest temperature ever measured on Earth, −89.2 °C, was in Antarctica.'],
    [0, 'Which is taller?', ['🦒', 'Giraffe'], ['🐴', 'Horse'], 'Giraffes are the tallest animals — up to about 5.5 m tall.'],
    [0, 'Which is faster?', ['🐆', 'Cheetah'], ['🐌', 'Snail'], 'A garden snail moves only about 1 m in a minute.'],
    [0, 'Which is hotter?', ['♨️', 'Boiling water'], ['🧊', 'Ice cubes'], 'Water boils at 100 °C and freezes at 0 °C.'],
    [0, 'Which is bigger?', ['☀️', 'The Sun'], ['🌍', 'Earth'], 'About 1.3 million Earths could fit inside the Sun.'],
    [1, 'Which is bigger?', ['🪐', 'Jupiter'], ['🌍', 'Earth'], 'Jupiter is about 11 times wider than Earth.'],
    [1, 'Which is longer?', ['🐋', 'Blue whale'], ['🚌', 'School bus'], 'A big blue whale is about as long as two and a half school buses.'],
    [1, 'Which is heavier?', ['🌍', 'Earth'], ['🌕', 'The Moon'], 'Earth is about 81 times heavier than the Moon.'],
    [1, 'Which egg is heavier?', ['🪺', 'Ostrich egg'], ['🥚', 'Chicken egg'], 'One ostrich egg weighs about as much as 24 chicken eggs.'],
    [2, 'Which is hotter?', ['🟠', 'Venus'], ['⚪', 'Mercury'], 'Venus averages about 465 °C — hot enough to melt lead.'],
    [2, 'Which is really bigger?', ['☀️', 'The Sun'], ['🌕', 'The Moon'], 'The Sun is about 400 times wider than the Moon but also about 400 times farther away, so they look the same size.'],
    [2, 'Which is faster?', ['💡', 'Light'], ['🔊', 'Sound'], 'That is why you see lightning before you hear the thunder.'],
    [2, 'Which is heavier?', ['🥇', 'Gold bar'], ['🪵', 'Same-size block of wood'], 'Gold is about 19 times denser than water, while most wood floats.']
  ];
  // [name, flag, continent, fact]
  const FLAGS = [
    ['Japan', '🇯🇵', 'Asia', 'Japan is made up of thousands of islands.'], ['Brazil', '🇧🇷', 'South America', 'Most of the Amazon rainforest is in Brazil.'],
    ['Kenya', '🇰🇪', 'Africa', 'Kenya is famous for savanna wildlife like lions, zebras and giraffes.'], ['Nigeria', '🇳🇬', 'Africa', 'Nigeria has more people than any other country in Africa.'],
    ['Canada', '🇨🇦', 'North America', 'Canada has more lakes than any other country.'], ['Mexico', '🇲🇽', 'North America', 'People in Mexico have made chocolate drinks from cacao for thousands of years.'],
    ['France', '🇫🇷', 'Europe', 'The Eiffel Tower in Paris is about 330 m tall.'], ['Italy', '🇮🇹', 'Europe', 'On a map, Italy is shaped a bit like a boot.'],
    ['India', '🇮🇳', 'Asia', 'India has more people than any other country.'], ['China', '🇨🇳', 'Asia', 'The Great Wall of China stretches for thousands of kilometres.'],
    ['Australia', '🇦🇺', 'Oceania', 'Koalas live in the wild only in Australia.'], ['Egypt', '🇪🇬', 'Africa', 'The Great Pyramid of Giza is more than 4,500 years old.'],
    ['United Kingdom', '🇬🇧', 'Europe', "The UK's flag mixes the crosses of England, Scotland and Ireland."], ['United States', '🇺🇸', 'North America', 'The US flag has 50 stars — one for each state.'],
    ['Argentina', '🇦🇷', 'South America', 'Aconcagua in Argentina is the highest mountain in the Americas.'], ['South Korea', '🇰🇷', 'Asia', 'The Korean alphabet, Hangul, was invented in the 1400s.'],
    ['Germany', '🇩🇪', 'Europe', 'Germany is famous for fairy-tale castles like Neuschwanstein.'], ['Peru', '🇵🇪', 'South America', 'The ancient city of Machu Picchu sits high in the Andes mountains of Peru.'],
    ['Ghana', '🇬🇭', 'Africa', 'Ghana is one of the biggest growers of cocoa beans, used to make chocolate.'], ['New Zealand', '🇳🇿', 'Oceania', 'The kiwi, a bird that cannot fly, is a symbol of New Zealand.'],
    ['Thailand', '🇹🇭', 'Asia', "The elephant is Thailand's national animal."], ['Spain', '🇪🇸', 'Europe', 'Spanish is one of the most spoken languages in the world.'],
    ['Jamaica', '🇯🇲', 'North America', 'Jamaica is an island in the Caribbean Sea.']
  ];
  const CONTINENTS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];
  const HAB = {
    ocean: ['🌊', 'Ocean', 'Oceans cover about 71% of Earth’s surface.'], desert: ['🏜️', 'Desert', 'Deserts get less than 25 cm of rain in a whole year.'],
    polar: ['🧊', 'Polar ice', 'Polar bears live in the Arctic and emperor penguins in Antarctica — they never meet in the wild!'],
    jungle: ['🌴', 'Rainforest', 'Rainforests are home to more than half of all the kinds of plants and animals on land.'],
    savanna: ['🌾', 'Savanna', 'Savannas are warm grasslands with scattered trees, like the Serengeti in Africa.'], farm: ['🏡', 'Farm', 'Cows have a stomach with four parts to help them digest grass.']
  };
  const ANIMALS = [['🐙', 'Octopus', 'ocean'], ['🐬', 'Dolphin', 'ocean'], ['🦈', 'Shark', 'ocean'], ['🐳', 'Whale', 'ocean'], ['🐠', 'Clownfish', 'ocean'],
    ['🐪', 'Camel', 'desert'], ['🦂', 'Scorpion', 'desert'], ['🦊', 'Fennec fox', 'desert'], ['🐻‍❄️', 'Polar bear', 'polar'], ['🐧', 'Emperor penguin', 'polar'], ['🦌', 'Reindeer', 'polar'],
    ['🦜', 'Parrot', 'jungle'], ['🐒', 'Monkey', 'jungle'], ['🦥', 'Sloth', 'jungle'], ['🦧', 'Orangutan', 'jungle'], ['🐆', 'Jaguar', 'jungle'],
    ['🦁', 'Lion', 'savanna'], ['🦒', 'Giraffe', 'savanna'], ['🦓', 'Zebra', 'savanna'], ['🦏', 'Rhino', 'savanna'],
    ['🐄', 'Cow', 'farm'], ['🐖', 'Pig', 'farm'], ['🐑', 'Sheep', 'farm'], ['🐓', 'Chicken', 'farm']];
  const PLANETS = [['Mercury', '#e2ddd5', '#8a8178', 0.38], ['Venus', '#ffe6b0', '#d19a3d', 0.95], ['Earth', '#8fd0ff', '#1f6fd1', 1], ['Mars', '#ffab80', '#c2401c', 0.53],
    ['Jupiter', '#f6dcb4', '#b8743a', 2.2], ['Saturn', '#fdecc0', '#c9a24f', 1.9], ['Uranus', '#d4fdff', '#4fc7d4', 1.4], ['Neptune', '#a6c0ff', '#2f4fd8', 1.35]];
  // order: [topic, band, prompt, [items in order], [firstLabel, lastLabel], fact]
  const ORDERS = [
    ['space', 0, 'Sort the planets: closest to the Sun first!', 'planets', ['☀️ Closest', 'Farthest'], 'The planets in order are Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune.'],
    ['space', 2, 'Sort the planets from smallest to biggest!', ['Mercury', 'Mars', 'Venus', 'Earth', 'Neptune', 'Uranus', 'Saturn', 'Jupiter'].map(n => 'P:' + n), ['Smallest', 'Biggest'], 'Mercury is the smallest planet and Jupiter is the biggest. Venus is just a little smaller than Earth.'],
    ['water', 1, 'Put the water cycle in order, starting with the Sun heating the sea.', ['☀️ Evaporation', '☁️ Condensation', '🌧️ Precipitation', '🌊 Collection'], ['First', 'Last'], 'The water cycle never stops — the water you drink may once have been drunk by a dinosaur!'],
    ['plants', 0, 'How does a plant grow? Put it in order!', ['🌰 Seed', '🌱 Sprout', '🌿 Young plant', '🌸 Flower'], ['First', 'Last'], 'A seed holds a tiny baby plant and food to help it start growing.'],
    ['animals', 1, 'Put the frog life cycle in order!', ['🫧 Eggs', '〰️ Tadpole', '🦎 Froglet', '🐸 Frog'], ['First', 'Last'], 'A mass of frog eggs is called frogspawn.'],
    ['animals', 0, 'Put the butterfly life cycle in order!', ['🥚 Egg', '🐛 Caterpillar', '🎁 Chrysalis', '🦋 Butterfly'], ['First', 'Last'], 'This big change is called metamorphosis.'],
    ['compare', 0, 'Sort the animals from smallest to biggest!', ['🐜 Ant', '🐈 Cat', '🐎 Horse', '🐘 Elephant', '🐋 Blue whale'], ['Smallest', 'Biggest'], 'The blue whale is the biggest animal that has ever lived.'],
    ['world', 2, 'Sort the continents from biggest to smallest!', ['Asia', 'Africa', 'North America', 'South America', 'Antarctica', 'Europe', 'Oceania'], ['Biggest', 'Smallest'], 'Asia is so big that it covers about 30% of all the land on Earth.']
  ];
  // Stylised continents: circles [x, y, r] in normalised world coordinates.
  const LAND = {
    'North America': [[.18, .25, .09], [.11, .17, .07], [.26, .17, .06], [.2, .38, .06], [.25, .48, .035], [.36, .09, .04]],
    'South America': [[.3, .6, .07], [.32, .72, .055], [.3, .84, .04]], Europe: [[.5, .2, .05], [.45, .25, .035], [.55, .15, .045]],
    Africa: [[.52, .45, .08], [.57, .58, .07], [.56, .7, .05]], Asia: [[.68, .22, .09], [.8, .2, .08], [.72, .38, .07], [.86, .34, .05], [.62, .31, .05]],
    Oceania: [[.86, .68, .06], [.93, .8, .025]]
  };
  const SPOTS = { 'North America': [[.18, .25], [.2, .4]], 'South America': [[.31, .64], [.31, .78]], Europe: [[.5, .2]], Africa: [[.52, .45], [.57, .63]],
    Asia: [[.7, .24], [.81, .22], [.73, .39]], Oceania: [[.86, .68]], Antarctica: [[.45, .955], [.68, .955]], ocean: [[.07, .62], [.41, .43], [.69, .6], [.95, .5], [.43, .82]] };
  const HAB_SPOT = { ocean: 'ocean', desert: 'Africa', polar: 'Antarctica', jungle: 'South America', savanna: 'Africa', farm: 'Europe' };
  const CHEER = ['Awesome!', 'Brilliant!', 'You got it!', 'Super smart!', 'Fantastic!', 'Great thinking!'];
  const TRY = ['Good try!', 'Nice effort!', 'Almost!', 'Ooh, so close!'];

  const css = `
.pe-root{position:absolute;inset:0;overflow:hidden;font-family:ui-rounded,"Nunito","Segoe UI Rounded","Trebuchet MS",system-ui,sans-serif;color:#22184a;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.pe-root canvas{position:absolute;inset:0;width:100%;height:100%}
.pe-btn{font:inherit;border:0;cursor:pointer;border-radius:20px;min-height:56px;min-width:56px;padding:0 20px;font-size:19px;font-weight:900;color:#fff;background:#7c5cff;box-shadow:0 5px 0 rgba(0,0,0,.22);transition:transform .14s cubic-bezier(.3,1.6,.5,1);touch-action:manipulation}
.pe-btn:active{transform:translateY(3px) scale(.96);box-shadow:0 2px 0 rgba(0,0,0,.22)}
.pe-big{font-size:24px;min-height:68px;padding:0 34px;border-radius:26px;background:linear-gradient(180deg,#ffd84a,#ff9f1a);color:#5a2a00;box-shadow:0 7px 0 #c46a00,0 12px 30px rgba(255,140,0,.4)}
.pe-ghost{background:rgba(255,255,255,.88);color:#4b3a8f}
.pe-layer{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none}.pe-layer>*{pointer-events:auto}
.pe-hud{display:flex;align-items:center;gap:8px;padding:8px 10px}
.pe-pill{background:rgba(255,255,255,.9);border-radius:999px;padding:9px 14px;font-weight:900;font-size:16px;white-space:nowrap;box-shadow:0 3px 0 rgba(0,0,0,.12)}
.pe-dots{flex:1;display:flex;gap:4px;justify-content:center;flex-wrap:wrap;pointer-events:none}
.pe-dots i{width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,.45);border:2px solid #fff}.pe-dots i.ok{background:#3ee07a}.pe-dots i.no{background:#ffb84d}.pe-dots i.cur{transform:scale(1.35);background:#fff}
.pe-dim{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(25,12,70,.4);z-index:3}
.pe-card{background:#fff;border-radius:30px;padding:20px;width:100%;max-width:620px;max-height:96%;overflow-y:auto;text-align:center;box-shadow:0 22px 60px rgba(0,0,0,.35);animation:pe-up .55s cubic-bezier(.3,1.5,.5,1)}
@keyframes pe-up{from{transform:translateY(60px) scale(.9);opacity:0}}
.pe-pop{animation:pe-pop .55s cubic-bezier(.3,1.8,.5,1) both}@keyframes pe-pop{from{transform:scale(0);opacity:0}}
.pe-bob{display:inline-block;animation:pe-bob 1.6s ease-in-out infinite}@keyframes pe-bob{50%{transform:translateY(-10px) rotate(-5deg)}}
.pe-title{font-size:clamp(40px,10.5vw,72px);font-weight:900;color:#fff;margin:0;line-height:1;text-shadow:0 5px 0 #1f6fd1,0 10px 26px rgba(0,40,120,.5)}
.pe-chip{font:inherit;font-weight:900;font-size:17px;min-height:56px;padding:0 18px;border-radius:999px;border:3px solid #7c5cff;background:#fff;color:#7c5cff;cursor:pointer}
.pe-chip.on{background:#7c5cff;color:#fff;transform:scale(1.07)}
.pe-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:12px}
.pe-tag{display:inline-block;border-radius:999px;padding:6px 14px;color:#fff;font-weight:900;font-size:15px}
.pe-q{font-size:clamp(20px,5.2vw,26px);font-weight:900;margin:12px 4px 14px;line-height:1.25}
.pe-opts{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pe-opt{font:inherit;font-weight:900;font-size:19px;min-height:72px;border-radius:20px;border:4px solid #e7e0ff;background:#f7f4ff;color:#2b2150;cursor:pointer;padding:8px;transition:transform .2s cubic-bezier(.3,1.7,.5,1);box-shadow:0 4px 0 #ddd3ff}
.pe-opt:active{transform:scale(.96)}.pe-opt.flag{font-size:52px;min-height:96px}.pe-opt.big{min-height:150px;font-size:18px}.pe-opt.big b{display:block;font-size:64px;line-height:1.2}
.pe-opt.ok{background:#d9ffe4;border-color:#22c55e;box-shadow:0 4px 0 #22c55e;transform:scale(1.05)}.pe-opt.no{background:#ffe6e0;border-color:#ff8a70;animation:pe-shake .45s}
.pe-opt.tf{min-height:96px;font-size:26px}
@keyframes pe-shake{20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}
.pe-tray{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;min-height:76px;padding:8px;border-radius:20px;background:#f3efff}
.pe-item{font:inherit;font-weight:900;font-size:14px;min-width:68px;min-height:68px;border-radius:18px;border:3px solid #d8ccff;background:#fff;color:#2b2150;cursor:grab;touch-action:none;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 8px;box-shadow:0 4px 0 #d8ccff;transition:transform .2s cubic-bezier(.3,1.7,.5,1)}
.pe-item b{font-size:32px;line-height:1.1}.pe-item.sel{border-color:#ffb800;box-shadow:0 0 0 5px rgba(255,184,0,.4);transform:scale(1.1)}.pe-item.no{animation:pe-shake .45s;border-color:#ff8a70}
.pe-item.done{pointer-events:none;cursor:default;transform:scale(.85);box-shadow:none}.pe-item.ghost{position:absolute;z-index:20;pointer-events:none;transform:scale(1.15) rotate(-4deg);box-shadow:0 14px 30px rgba(0,0,0,.25);transition:none}
.pe-item.lift{opacity:.3}
.pe-bins{display:grid;gap:8px;margin-top:10px}
.pe-bin{font:inherit;border-radius:22px;border:4px dashed #b9a8ff;background:#faf8ff;min-height:110px;padding:6px;display:flex;flex-direction:column;align-items:center;cursor:pointer;color:#4b3a8f;font-weight:900;font-size:16px;transition:transform .2s cubic-bezier(.3,1.7,.5,1),background .2s}
.pe-bin>span{font-size:30px}.pe-bin .in{display:flex;flex-wrap:wrap;gap:4px;justify-content:center}
.pe-bin.hot{background:#fff4c7;border-color:#ffb800;transform:scale(1.04)}
.pe-slots{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:10px}
.pe-slot{font:inherit;flex:0 1 84px;min-width:56px;width:84px;min-height:92px;border-radius:18px;border:4px dashed #b9a8ff;background:#faf8ff;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:4px;cursor:pointer;color:#7a6fa8;font-weight:900;font-size:12px}
.pe-slot.hot{background:#fff4c7;border-color:#ffb800}.pe-slot .pe-item{min-width:0;width:100%;min-height:60px;margin-top:2px;padding:2px;font-size:11px}
.pe-planet{border-radius:50%;display:inline-block;position:relative}
.pe-fb{min-height:28px;font-weight:900;font-size:18px;margin-top:10px}
.pe-fact{background:linear-gradient(160deg,#fff7c9,#ffe1f0);border-radius:24px;padding:16px;margin:10px 0;font-size:19px;font-weight:800;line-height:1.35}
.pe-stamp{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;width:74px;height:74px;border-radius:50%;border:4px dashed currentColor;font-size:30px;margin:4px;position:relative;transform:rotate(-8deg);background:rgba(255,255,255,.7)}
.pe-stamp small{font-size:10px;font-weight:900;line-height:1}.pe-stamp.off{color:#c8c2dc!important;filter:grayscale(1);opacity:.6}
.pe-stamp em{position:absolute;right:-6px;top:-6px;background:#ff4d6d;color:#fff;border-radius:999px;font-style:normal;font-size:12px;font-weight:900;padding:2px 6px}
.pe-stamp.gold{box-shadow:0 0 0 4px #ffd84a}.pe-stamp.silver{box-shadow:0 0 0 4px #cfd8e3}
.pe-thud{animation:pe-thud .7s cubic-bezier(.3,1.6,.5,1) both}@keyframes pe-thud{0%{transform:scale(3) rotate(-30deg);opacity:0}60%{transform:scale(.9) rotate(-8deg);opacity:1}100%{transform:scale(1) rotate(-8deg)}}
.pe-facts{text-align:left;margin:8px 0;padding:0;list-style:none}.pe-facts li{background:#f6f2ff;border-radius:14px;padding:8px 10px;margin:6px 0;font-weight:700;font-size:14px}
`;

  ArcadeGames.register({
    id: 'planet-explorer', title: 'Planet Explorer', zone: 'kids', icon: '🌍', color: '#1fa2ff',
    tagline: 'Hop around the world and the stars collecting passport stamps!',
    learns: 'Science & geography: animals, space, flags, water, plants, body, magnets',
    create(root, api) {
      const offs = [];
      const on = (t, e, f, o) => { t.addEventListener(e, f, o); offs.push(() => t.removeEventListener(e, f, o)); };
      const el = (tag, cls, html, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; if (parent) parent.appendChild(n); return n; };
      const btn = (cls, html, fn, parent) => { const b = el('button', cls, html, parent); b.onclick = (e) => { e.stopPropagation(); fn(e); }; return b; };
      const rnd = (n) => Math.floor(Math.random() * n), pick = (a) => a[rnd(a.length)];
      const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const hero = (api.character && api.character.emoji) || '🧭', heroCol = (api.character && api.character.color) || '#ff7a1a';

      const wrap = el('div', 'pe-root', null, root);
      el('style', null, css, wrap);
      const cv = el('canvas', null, null, wrap), ctx = cv.getContext('2d');
      const layer = el('div', 'pe-layer', null, wrap);
      const fx = el('canvas', null, null, wrap); fx.style.pointerEvents = 'none'; fx.style.zIndex = 9; const fxc = fx.getContext('2d');
      const save = Object.assign({ band: 0, stamps: {}, best: 0, seen: [] }, api.storage.get('save', {}) || {});
      const store = () => api.storage.set('save', save);

      let W = 0, H = 0, raf = 0, last = 0, clock = 0, paused = false, timers = [], parts = [], keyMap = null;
      let state = 'start', R = null, drag = null;
      const later = (ms, fn) => timers.push({ at: clock + ms, fn });
      const stars = Array.from({ length: 70 }, () => [Math.random(), Math.random(), Math.random() * 1.6 + .4, Math.random() * 6]);
      const clouds = Array.from({ length: 5 }, (_, i) => [Math.random(), .3 + Math.random() * .6, .6 + Math.random() * .6, (i % 2 ? 1 : -1) * (.006 + Math.random() * .008)]);

      function resize() {
        const d = devicePixelRatio || 1; W = wrap.clientWidth; H = wrap.clientHeight;
        for (const c of [cv, fx]) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
        ctx.setTransform(d, 0, 0, d, 0, 0); fxc.setTransform(d, 0, 0, d, 0, 0);
      }
      // ---------- geometry ----------
      function geo() {
        const top = 64, bot = 20, skyH = Math.max(90, (H - top - bot) * .2), wy = top + skyH + 8, wh = H - wy - bot;
        return { top, skyH, wx: 10, wy, ww: W - 20, wh, S: Math.sqrt((W - 20) * wh) };
      }
      function spotXY(s) {
        const g = geo();
        if (s.sky != null) return [g.wx + g.ww * (.2 + s.sky * .107), g.top + g.skyH * .55];
        return [g.wx + g.ww * s.x, g.wy + g.wh * s.y];
      }
      // ---------- question generation ----------
      function bandOk(b, diff) { return b <= diff; }
      function choose(list, diff, keyFn) {
        let c = list.filter(q => bandOk(q.b, diff) && !R.used.has(keyFn(q)));
        if (!c.length) c = list.filter(q => bandOk(q.b, diff));
        const fresh = c.filter(q => !save.seen.includes(keyFn(q)));
        if (fresh.length) c = fresh;
        const top = c.filter(q => q.b === diff);
        const q = (top.length && Math.random() < .75) ? pick(top) : pick(c);
        R.used.add(keyFn(q)); save.seen.push(keyFn(q)); if (save.seen.length > 60) save.seen.shift();
        return q;
      }
      const TFQ = TF.map(([t, b, s, a, f]) => ({ t, b, s, a, f })), MCQ = MC.map(([t, b, q, o, f, e]) => ({ t, b, q, o, f, e }));
      function makeQ(topic, diff) {
        const kinds = [];
        const tf = TFQ.filter(q => q.t === topic), mc = MCQ.filter(q => q.t === topic), ord = ORDERS.filter(o => o[0] === topic && o[1] <= diff);
        if (topic === 'animals' && !R.kinds.has('habitat')) return habitatQ(diff);
        if (topic === 'animals') kinds.push('habitat');
        if (topic === 'world') kinds.push('flag', 'flag', 'flag');
        if (topic === 'compare') kinds.push('cmp', 'cmp', 'cmp');
        if (ord.length && !R.kinds.has('order:' + topic)) kinds.push('order', 'order');
        if (tf.length) kinds.push('tf', 'tf');
        if (mc.length) kinds.push('mc', 'mc');
        const k = pick(kinds);
        if (k === 'habitat') return habitatQ(diff);
        if (k === 'order') return orderQ(pick(ord), diff);
        if (k === 'flag') return flagQ(diff);
        if (k === 'cmp') {
          if (Math.random() < .15 && diff >= 2) { const q = MCQ.find(m => m.t === 'compare'); if (!R.used.has(q.q)) { R.used.add(q.q); return mcQ(q, topic); } }
          const c = choose(CMP.map(([b, q, a, w, f]) => ({ b, q, a, w, f })), diff, q => q.a[1] + q.q);
          const opts = shuffle([c.a, c.w]);
          return { type: 'cmp', topic, prompt: c.q, opts: opts.map(o => `<b>${o[0]}</b>${o[1]}`), ans: opts.indexOf(c.a), fact: c.f, emoji: c.a[0], right: c.a[1] };
        }
        if (k === 'tf') { const q = choose(tf, diff, q => q.s); return { type: 'tf', topic, prompt: q.s, opts: ['👍 True', '👎 False'], ans: q.a ? 0 : 1, fact: q.f, emoji: TOPICS[topic][0], right: q.a ? 'True' : 'False' }; }
        return mcQ(choose(mc, diff, q => q.q), topic);
      }
      function mcQ(q, topic) { const opts = shuffle(q.o); return { type: 'mc', topic, prompt: q.q, opts, ans: opts.indexOf(q.o[0]), fact: q.f, emoji: q.e, right: q.o[0] }; }
      function flagQ(diff) {
        const c = choose(FLAGS.map(([n, f, k, fact]) => ({ n, f, k, fact, b: 0 })), 2, q => q.n);
        const others = shuffle(FLAGS.filter(x => x[0] !== c.n)).slice(0, diff === 0 ? 2 : 3);
        const v = diff === 0 ? pick(['which', 'name']) : diff === 1 ? pick(['which', 'name', 'cont']) : pick(['which', 'cont', 'cont']);
        let q;
        if (v === 'which') { const o = shuffle([c.f, ...others.map(x => x[1])]); q = { type: 'mc', flag: true, prompt: `Which flag belongs to <u>${c.n}</u>?`, opts: o, ans: o.indexOf(c.f) }; }
        else if (v === 'name') { const o = shuffle([c.n, ...others.map(x => x[0])]); q = { type: 'mc', prompt: `<span style="font-size:64px">${c.f}</span><br>Whose flag is this?`, opts: o, ans: o.indexOf(c.n) }; }
        else { const o = shuffle([c.k, ...shuffle(CONTINENTS.filter(x => x !== c.k)).slice(0, 2 + (diff > 1 ? 1 : 0))]); q = { type: 'mc', prompt: `${c.f} ${c.n} is on which continent?`, opts: o, ans: o.indexOf(c.k) }; }
        return Object.assign(q, { topic: 'world', fact: c.fact, emoji: c.f, right: v === 'cont' ? c.k : c.n, cont: c.k });
      }
      function habitatQ(diff) {
        R.kinds.add('habitat');
        const nh = diff === 0 ? 2 : 3, per = diff === 2 ? 2 : diff === 1 ? [2, 1, 1] : [2, 1];
        const habs = shuffle(Object.keys(HAB)).slice(0, nh);
        let items = [];
        habs.forEach((h, i) => { const n = Array.isArray(per) ? per[i] : per; shuffle(ANIMALS.filter(a => a[2] === h)).slice(0, n).forEach(a => items.push({ key: a[1], html: `<b>${a[0]}</b>${a[1]}`, tgt: h, name: a[1] })); });
        const fh = pick(habs);
        return { type: 'habitat', topic: 'animals', prompt: 'Help each animal get home! Drag it (or tap it, then tap its home).', items: shuffle(items), habs, fact: HAB[fh][2], emoji: HAB[fh][0], hab: habs[0] };
      }
      function planetHTML(n, sz) {
        const p = PLANETS.find(x => x[0] === n), s = Math.round(sz * (0.6 + Math.min(1, p[3] / 2.2) * .7));
        const stripes = n === 'Jupiter' ? ',repeating-linear-gradient(0deg,rgba(150,80,30,.25) 0 4px,transparent 4px 9px)' : '';
        const ring = n === 'Saturn' ? `<i style="position:absolute;left:-30%;top:42%;width:160%;height:16%;border-radius:50%;border:3px solid #d8b768;transform:rotate(-14deg)"></i>` : '';
        return `<span class="pe-planet" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,${p[1]},${p[2]})${stripes}">${ring}</span>`;
      }
      function orderQ(o, diff) {
        R.kinds.add('order:' + o[0]);
        let items = o[3];
        if (items === 'planets') { const n = [3, 4, 6][diff]; const idx = shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, n).sort((a, b) => a - b); items = idx.map(i => 'P:' + PLANETS[i][0]); }
        else if (items.length > 5 && diff < 2) items = items.slice(0, 5);
        else if (o[0] === 'compare' && diff === 0) items = items.slice(0, 4);
        const list = items.map((s, i) => {
          if (s.startsWith('P:')) { const n = s.slice(2); return { key: n, html: `<b>${planetHTML(n, 34)}</b>${n}`, tgt: i, name: n }; }
          const m = s.match(/^(\S+)\s(.+)$/), hasE = m && /\p{Extended_Pictographic}|〰️|🫧/u.test(m[1]);
          return { key: s, html: hasE ? `<b>${m[1]}</b>${m[2]}` : `<b>🌐</b>${s}`, tgt: i, name: hasE ? m[2] : s };
        });
        return { type: 'order', topic: o[0], prompt: o[2], items: shuffle(list), n: list.length, labels: o[4], fact: o[5], emoji: o[0] === 'space' ? '🪐' : TOPICS[o[0]][0] };
      }
      // ---------- round ----------
      function planTopics() {
        let ts = shuffle(TKEYS).concat(shuffle(TKEYS).slice(0, 2));
        for (let k = 0; k < 20; k++) for (let i = 1; i < ts.length; i++) if (ts[i] === ts[i - 1]) { const j = rnd(ts.length); [ts[i], ts[j]] = [ts[j], ts[i]]; }
        return ts;
      }
      function newRound() {
        const topics = planTopics(), usedSpots = new Set();
        let skyFree = shuffle([0, 1, 2, 3, 4, 5, 6, 7]), prev = { x: .06, y: .2 };
        const takeSpot = (group) => {
          const all = Object.keys(SPOTS).flatMap(g => SPOTS[g].map((p, i) => ({ g, i, x: p[0], y: p[1] })));
          let c = all.filter(s => s.g === group && !usedSpots.has(s.g + s.i));
          if (!c.length) c = all.filter(s => s.g !== 'ocean' && !usedSpots.has(s.g + s.i));
          if (!c.length) c = all;
          c.sort((a, b) => Math.hypot(a.x - prev.x, a.y - prev.y) - Math.hypot(b.x - prev.x, b.y - prev.y));
          const s = pick(c.slice(0, 2)); usedSpots.add(s.g + s.i); prev = s; return { x: s.x + (Math.random() - .5) * .03, y: s.y + (Math.random() - .5) * .03 };
        };
        R = { i: -1, topics, used: new Set(), kinds: new Set(), diff: save.band, streak: 0, bestStreak: 0, correct: 0, results: [], facts: [], newStamps: {}, stations: [] };
        R.stations = topics.map(t => {
          if (t === 'space') return { t, sky: skyFree.pop() };
          const group = t === 'water' ? 'ocean' : t === 'world' ? pick(CONTINENTS) : t === 'animals' ? pick(Object.values(HAB_SPOT)) : pick(['Asia', 'Africa', 'North America', 'South America', 'Europe', 'Oceania']);
          return Object.assign({ t }, takeSpot(group));
        });
        R.base = { x: .06, y: .2 };
        R.hero = { from: R.base, to: R.base, t: 1 };
      }
            function hopTo(i) {
        state = 'hop'; R.i = i; api.sfx('whoosh');
        R.hero = { from: i ? R.stations[i - 1] : R.base, to: R.stations[i], t: 0 };
        renderHud();
        later(1000, () => { if (state === 'hop') { state = 'map'; renderHud(); later(450, () => { if (state === 'map') openChallenge(); }); } });
      }
      // ---------- screens ----------
      function clearLayer() { layer.innerHTML = ''; drag = null; }
      function passportHTML(highlight) {
        return TKEYS.map(t => { const n = save.stamps[t] || 0, T = TOPICS[t]; const tier = n >= 25 ? ' gold' : n >= 10 ? ' silver' : '';
          return `<span class="pe-stamp${n ? tier : ' off'}${highlight && highlight[t] ? ' pe-thud' : ''}" style="color:${T[2]}">${T[0]}<small>${T[1].split(' ')[0]}</small>${n ? `<em>${n}</em>` : ''}</span>`; }).join('');
      }
      function showStart() {
        state = 'start'; clearLayer(); R = null;
        const dim = el('div', 'pe-dim', null, layer); dim.style.background = 'linear-gradient(180deg,rgba(40,20,120,.35),rgba(20,90,200,.25))';
        const c = el('div', 'pe-card', null, dim); c.style.background = 'rgba(255,255,255,.94)';
        el('div', null, `<span class="pe-bob" style="font-size:66px">${hero}</span><span style="font-size:46px">🎈</span>`, c);
        const h = el('h1', 'pe-title pe-pop', 'Planet Explorer', c); h.style.cssText = 'color:#1f6fd1;text-shadow:0 4px 0 #ffd84a;font-size:clamp(36px,9vw,58px)';
        el('p', null, '<b style="font-size:17px">Hop between 10 stations on the map, solve each fun challenge and fill your passport with stamps!</b>', c);
        el('div', null, `<b style="color:#7a6fa8">🛂 My passport</b><div>${passportHTML()}</div>`, c);
        el('div', null, '<b style="color:#7a6fa8">How old is the explorer?</b>', c);
        const chips = el('div', 'pe-row', null, c); chips.style.marginTop = '6px';
        const setBand = (i) => { save.band = i; store(); [...chips.children].forEach((ch, k) => ch.classList.toggle('on', k === i)); api.sfx('click'); };
        ['5–7', '8–10', '11–12'].forEach((t, i) => btn('pe-chip' + (save.band === i ? ' on' : ''), 'Age ' + t, () => setBand(i), chips));
        const row = el('div', 'pe-row', null, c);
        btn('pe-btn pe-big pe-pop', '🚀 Tap to start', begin, row);
        btn('pe-btn pe-ghost', '🏠 Exit', () => api.exit(), row);
        keyMap = (k) => { if (k === ' ' || k === 'Enter') { begin(); return true; } if ('123'.includes(k)) { setBand(+k - 1); return true; } };
      }
      function begin() { api.sfx('click'); newRound(); clearLayer(); buildHud(); state = 'map'; later(400, () => { if (R && state === 'map') hopTo(0); }); }
      let hud = null;
      function buildHud() {
        hud = el('div', 'pe-hud', null, layer);
        btn('pe-btn pe-ghost', '✕', () => { api.sfx('click'); showStart(); }, hud).style.fontSize = '20px';
        hud.dots = el('div', 'pe-dots', null, hud);
        hud.stamp = el('div', 'pe-pill', '', hud);
        const sp = el('div', null, null, layer); sp.style.cssText = 'flex:1;pointer-events:none';
        const bot = el('div', 'pe-row', null, layer); bot.style.cssText = 'margin:0 0 18px;justify-content:center';
        hud.go = btn('pe-btn pe-big', '🔍 Explore!', () => { if (state === 'map') openChallenge(); }, bot);
        renderHud();
        keyMap = (k) => { if ((k === ' ' || k === 'Enter') && state === 'map') { openChallenge(); return true; } };
      }
      function renderHud() {
        if (!hud || !R) return;
        hud.dots.innerHTML = R.stations.map((s, i) => `<i class="${i < R.results.length ? (R.results[i] ? 'ok' : 'no') : i === R.i ? 'cur' : ''}"></i>`).join('');
        hud.stamp.textContent = '🛂 ' + R.correct;
        const s = R.stations[R.i];
        hud.go.style.visibility = state === 'map' && s ? 'visible' : 'hidden';
        if (s) hud.go.textContent = TOPICS[s.t][0] + ' Explore ' + TOPICS[s.t][1] + '!';
      }

      // ---------- challenge ----------
      let C = null;
      function openChallenge() {
        if (state !== 'map' || !R || R.i < 0) return;
        state = 'ask'; api.sfx('pop'); renderHud();
        const st = R.stations[R.i];
        const q = makeQ(st.t, R.diff); C = { q, mistakes: 0, done: false };
        const dim = el('div', 'pe-dim', null, layer), card = el('div', 'pe-card', null, dim); C.dim = dim; C.card = card;
        const T = TOPICS[q.topic];
        el('div', null, `<span class="pe-tag" style="background:${T[2]}">${T[0]} ${T[1]}</span> <span class="pe-tag" style="background:#c8bff0">Stop ${R.i + 1} of 10</span>`, card);
        el('div', 'pe-q', q.prompt, card);
        C.body = el('div', null, null, card);
        C.fb = el('div', 'pe-fb', '', card);
        if (q.type === 'tf' || q.type === 'mc' || q.type === 'cmp') {
          const g = el('div', 'pe-opts', null, C.body);
          if (q.opts.length === 3 && !q.flag) g.style.gridTemplateColumns = '1fr';
          if (q.flag) g.style.gridTemplateColumns = q.opts.length > 3 ? '1fr 1fr' : '1fr 1fr 1fr';
          C.btns = q.opts.map((o, i) => btn('pe-opt' + (q.flag ? ' flag' : '') + (q.type === 'cmp' ? ' big' : '') + (q.type === 'tf' ? ' tf' : ''), o, () => answer(i), g));
          keyMap = (k) => { const n = +k; if (n >= 1 && n <= q.opts.length) { answer(n - 1); return true; } if (q.type === 'tf' && (k === 't' || k === 'f')) { answer(k === 't' ? 0 : 1); return true; } if (state === 'fact' && (k === ' ' || k === 'Enter')) { nextStop(); return true; } };
        } else buildDrag(q);
      }
      function answer(i) {
        if (C.done) return; C.done = true;
        const q = C.q, ok = i === q.ans;
        C.btns.forEach((b, k) => { b.disabled = true; if (k === q.ans) b.classList.add('ok'); });
        if (!ok) C.btns[i].classList.add('no');
        finish(ok, C.btns[q.ans]);
      }
      function buildDrag(q) {
        C.sel = null; C.left = q.items.length;
        const tray = el('div', 'pe-tray', null, C.body);
        C.chips = q.items.map(it => { const b = el('button', 'pe-item', it.html, tray); b.dataset.key = it.key; b.it = it; return b; });
        if (q.type === 'habitat') {
          const bins = el('div', 'pe-bins', null, C.body); bins.style.gridTemplateColumns = `repeat(${q.habs.length},1fr)`;
          C.tgts = q.habs.map(h => { const b = el('button', 'pe-bin', `<span>${HAB[h][0]}</span>${HAB[h][1]}<div class="in"></div>`, bins); b.dataset.tgt = h; return b; });
        } else {
          const slots = el('div', 'pe-slots', null, C.body); if (q.n <= 5) slots.style.flexWrap = 'nowrap';
          C.tgts = Array.from({ length: q.n }, (_, i) => { const b = el('button', 'pe-slot', i === 0 ? q.labels[0] : i === q.n - 1 ? q.labels[1] : String(i + 1), slots); b.dataset.tgt = String(i); return b; });
        }
        C.chips.forEach(b => {
          b.onpointerdown = (e) => { if (b.classList.contains('done') || C.done) return; drag = { b, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; };
          b.onclick = (e) => { e.stopPropagation(); if (C.suppress) { C.suppress = false; return; } tapChip(b); };
        });
        C.tgts.forEach(t => { t.onclick = (e) => { e.stopPropagation(); if (C.sel) tryPlace(C.sel, t); else api.sfx('click'); }; });
        keyMap = (k) => {
          if (state === 'fact' && (k === ' ' || k === 'Enter')) { nextStop(); return true; }
          const n = +k; if (!(n >= 1)) return;
          if (q.type === 'habitat' && C.sel && n <= C.tgts.length) { tryPlace(C.sel, C.tgts[n - 1]); return true; }
          const free = C.chips.filter(c => !c.classList.contains('done')); if (n <= free.length) { tapChip(free[n - 1]); return true; }
        };
      }
      function tapChip(b) {
        if (b.classList.contains('done') || C.done) return;
        api.sfx('click');
        if (C.q.type === 'order') { const free = C.tgts.find(t => !t.filled); if (free) tryPlace(b, free); return; }
        C.chips.forEach(c => c.classList.toggle('sel', c === b && C.sel !== b));
        C.sel = C.sel === b ? null : b;
        C.tgts.forEach(t => t.classList.toggle('hot', !!C.sel));
        if (C.sel) C.fb.innerHTML = `<span style="color:#7c5cff">Now tap where the ${b.it.name} lives 👇</span>`;
      }
      function tryPlace(b, t) {
        if (C.q.type === 'order' && t.filled) return;
        const it = b.it, ok = String(it.tgt) === t.dataset.tgt;
        C.chips.forEach(c => c.classList.remove('sel')); C.tgts.forEach(x => x.classList.remove('hot')); C.sel = null;
        if (!ok) {
          C.mistakes++; b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); api.sfx('pop'); api.haptic(30);
          C.fb.innerHTML = C.q.type === 'habitat' ? `<span style="color:#e86a2c">Hmm, not quite! Where would a ${it.name} feel at home?</span>` : `<span style="color:#e86a2c">Not yet! Which one comes ${t.dataset.tgt === '0' ? 'first' : 'next'}?</span>`;
          return;
        }
        b.classList.remove('sel', 'no'); b.classList.add('done'); b.tabIndex = -1;
        if (C.q.type === 'habitat') t.querySelector('.in').appendChild(b); else { t.textContent = ''; t.appendChild(b); t.filled = true; }
        b.classList.add('pe-pop'); api.sfx('coin');
        const r = t.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); sparkle(r.left - wr.left + r.width / 2, r.top - wr.top + r.height / 2, '#ffd84a', 10);
        C.fb.innerHTML = `<span style="color:#16a34a">${pick(['Yes!', 'Great!', 'Perfect!', 'Nice!'])} ✨</span>`;
        if (--C.left === 0) { C.done = true; finish(C.mistakes <= (C.q.items.length > 4 ? 1 : 0), t); }
      }
      on(window, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 8) {
          drag.moved = true; const r = drag.b.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
          drag.g = drag.b.cloneNode(true); drag.g.classList.add('ghost'); drag.g.classList.remove('sel'); wrap.appendChild(drag.g);
          drag.ox = drag.x - r.left; drag.oy = drag.y - r.top; drag.wr = wr; drag.g.style.width = r.width + 'px'; drag.b.classList.add('lift'); api.sfx('click');
        }
        if (drag.moved) {
          drag.g.style.left = (e.clientX - drag.wr.left - drag.ox) + 'px'; drag.g.style.top = (e.clientY - drag.wr.top - drag.oy) + 'px';
          const t = targetAt(e.clientX, e.clientY); C.tgts.forEach(x => x.classList.toggle('hot', x === t));
        }
      });
      const targetAt = (x, y) => { const n = document.elementFromPoint(x, y); const t = n && n.closest && n.closest('[data-tgt]'); return t && C && C.tgts.includes(t) ? t : null; };
      const endDrag = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null;
        if (!d.moved) return;
        C.suppress = true; later(50, () => { if (C) C.suppress = false; });
        d.g.remove(); d.b.classList.remove('lift'); C.tgts.forEach(x => x.classList.remove('hot'));
        const t = e.type === 'pointerup' && targetAt(e.clientX, e.clientY);
        if (t && !C.done) tryPlace(d.b, t);
      };
      on(window, 'pointerup', endDrag); on(window, 'pointercancel', endDrag);

      function finish(ok, anchor) {
        const q = C.q, st = R.stations[R.i];
        R.results.push(ok); R.facts.push([q.emoji, q.fact]);
        if (ok) {
          R.correct++; R.streak++; R.bestStreak = Math.max(R.bestStreak, R.streak);
          if (R.streak >= 2 && R.diff < Math.min(2, save.band + 1)) { R.diff++; R.streak = 0; }
          save.stamps[q.topic] = (save.stamps[q.topic] || 0) + 1; R.newStamps[q.topic] = (R.newStamps[q.topic] || 0) + 1; store();
          api.progress('correct_answers', 1);
          C.fb.innerHTML = `<span style="color:#16a34a;font-size:22px">🎉 ${pick(CHEER)}</span>`; api.sfx('win'); api.haptic(30); confetti(70);
        } else {
          R.streak = 0; if (R.diff > Math.max(0, save.band - 1)) R.diff--;
          C.fb.innerHTML = q.type === 'habitat' || q.type === 'order' ? `<span style="color:#7c5cff">${pick(TRY)} You finished it — let's learn more!</span>` : `<span style="color:#7c5cff">${pick(TRY)} The answer is <b>${q.right}</b>.</span>`;
          api.sfx('pop');
        }
        if (anchor) { const r = anchor.getBoundingClientRect(), wr = wrap.getBoundingClientRect(); sparkle(r.left - wr.left + r.width / 2, r.top - wr.top + r.height / 2, ok ? '#3ee07a' : '#b9a8ff', 16); }
        st.done = ok ? 'ok' : 'try';
        later(1300, () => showFact(ok));
      }
      function showFact(ok) {
        if (!C || state !== 'ask') return;
        state = 'fact';
        const q = C.q, card = C.card, T = TOPICS[q.topic], first = ok && R.newStamps[q.topic] === 1;
        card.innerHTML = ''; card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
        el('div', null, `<span class="pe-bob" style="font-size:64px">${q.emoji}</span>`, card);
        el('div', null, '<b style="font-size:24px;color:#7c5cff">💡 Did you know?</b>', card);
        el('div', 'pe-fact', q.fact, card);
        if (ok) el('div', null, `<span class="pe-stamp pe-thud" style="color:${T[2]}">${T[0]}<small>${T[1].split(' ')[0]}</small></span><div style="font-weight:900;color:${T[2]}">${first ? 'New stamp in your passport!' : 'Another ' + T[1] + ' stamp!'}</div>`, card);
        const lastOne = R.i >= 9;
        const row = el('div', 'pe-row', null, card);
        btn('pe-btn pe-big pe-pop', lastOne ? '🏁 Finish expedition' : 'Next stop ➜', nextStop, row);
        if (ok) later(250, () => api.sfx('power'));
        renderHud();
      }
      function nextStop() {
        if (state !== 'fact') return;
        api.sfx('click'); C.dim.remove(); C = null;
        if (R.i >= 9) return endRound();
        state = 'map'; keyMap = (k) => { if ((k === ' ' || k === 'Enter') && state === 'map') { openChallenge(); return true; } };
        hopTo(R.i + 1);
      }
      function endRound() {
        state = 'end'; const r = R;
        const score = r.correct * 100 + r.bestStreak * 20;
        api.reward({ coins: 10 + r.correct * 10, xp: 20 + r.correct * 15 + r.facts.length * 3, reason: 'Planet Explorer: ' + r.correct + '/10 challenges' });
        api.progress('rounds', 1);
        const rep = api.reportScore(score) || {};
        save.best = Math.max(save.best || 0, score, rep.best || 0); store();
        api.sfx('level'); confetti(150);
        clearLayer(); hud = null;
        const dim = el('div', 'pe-dim', null, layer), c = el('div', 'pe-card', null, dim);
        el('div', null, `<span class="pe-bob" style="font-size:60px">${hero}</span><span style="font-size:44px">🏆</span>`, c);
        el('h2', null, '<span style="font-size:30px;color:#1f6fd1">Expedition complete!</span>', c);
        el('p', null, `<b style="font-size:18px">${r.correct} of 10 challenges · Score ${score} · Best ${save.best}${rep.isNewBest ? ' 🎉 New best!' : ''}</b>`, c);
        const row = el('div', 'pe-row', null, c);
        btn('pe-btn pe-big', '🔄 Play again', () => { api.sfx('click'); begin(); }, row);
        btn('pe-btn pe-ghost', '🏠 Exit', () => api.exit(), row);
        const got = Object.keys(r.newStamps);
        el('div', null, `<b style="color:#7a6fa8;display:block;margin-top:14px">🛂 ${got.length ? 'You earned ' + r.correct + ' passport stamp' + (r.correct > 1 ? 's' : '') + '!' : 'No stamps this time — next trip!'}</b><div>${passportHTML(r.newStamps)}</div>`, c);
        el('div', null, `<b style="font-size:20px;color:#7c5cff;display:block;margin-top:14px">📚 You learned ${r.facts.length} facts!</b>`, c);
        el('ul', 'pe-facts', r.facts.map(f => `<li>${f[0]} ${f[1]}</li>`).join(''), c);
        keyMap = (k) => { if (k === ' ' || k === 'Enter') { begin(); return true; } };
      }

      // ---------- particles ----------
      function confetti(n) {
        const cols = ['#ff5bb5', '#ffd23f', '#3ee07a', '#3b9cff', '#a463ff', '#ff8a3d'];
        for (let i = 0; i < n; i++) parts.push({ x: W / 2 + (Math.random() - .5) * W * .5, y: H * .3, vx: (Math.random() - .5) * 13, vy: -Math.random() * 12 - 4, g: .3, life: 1, dec: .007 + Math.random() * .006, s: 6 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, col: cols[i % 6] });
      }
      function sparkle(x, y, col, n) { for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n; parts.push({ x, y, vx: Math.cos(a) * 4, vy: Math.sin(a) * 4, g: .05, life: 1, dec: .03, s: 5, rot: 0, vr: .2, col, star: 1 }); } }
      function drawFx() {
        if (!parts.length && !fx._d) return;
        fxc.clearRect(0, 0, W, H); fx._d = parts.length > 0; parts = parts.filter(p => p.life > 0);
        for (const p of parts) {
          p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.rot += p.vr; p.life -= p.dec;
          fxc.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5)); fxc.save(); fxc.translate(p.x, p.y); fxc.rotate(p.rot); fxc.fillStyle = p.col;
          if (p.star) { fxc.beginPath(); for (let k = 0; k < 4; k++) { fxc.rotate(Math.PI / 2); fxc.lineTo(0, -p.s); fxc.lineTo(p.s * .25, -p.s * .25); } fxc.fill(); } else fxc.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
          fxc.restore();
        }
        fxc.globalAlpha = 1;
      }
      // ---------- map render ----------
      function draw(dt) {
        const g = geo(), t = clock / 1000;
        const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1150'); bg.addColorStop(.25, '#3a2a9a'); bg.addColorStop(.3, '#55c3ff'); bg.addColorStop(1, '#1f86e0');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        // sky band: stars, sun & planets
        const skyB = g.top + g.skyH;
        for (const s of stars) { const y = s[1] * skyB; ctx.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 1.5 + s[3])); ctx.fillStyle = '#fff'; ctx.fillRect(s[0] * W, y, s[2], s[2]); }
        ctx.globalAlpha = 1;
        const sy = g.top + g.skyH * .55, sx = g.wx + g.ww * .06, sr = Math.min(g.skyH * .42, 46);
        const sg = ctx.createRadialGradient(sx, sy, sr * .3, sx, sy, sr * 2); sg.addColorStop(0, 'rgba(255,220,90,.9)'); sg.addColorStop(1, 'rgba(255,160,40,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, sr * 2, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(sx + sr, sy); ctx.lineTo(g.wx + g.ww, sy); ctx.stroke(); ctx.setLineDash([]);
        PLANETS.forEach((p, i) => {
          const [x, y] = spotXY({ sky: i }), r = Math.max(5, Math.min(g.skyH * .2, 18, g.ww * .024 + 5) * (.5 + Math.min(1, p[3] / 2.2) * .6)) * (1 + Math.sin(t * 2 + i) * .03);
          const pg = ctx.createRadialGradient(x - r * .3, y - r * .3, 1, x, y, r); pg.addColorStop(0, p[1]); pg.addColorStop(1, p[2]);
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
          if (p[0] === 'Saturn') { ctx.strokeStyle = '#e6c77a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r * .45, -.25, 0, 7); ctx.stroke(); }
        });
        // ocean & waves
        ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2;
        for (let k = 0; k < 9; k++) { const y = g.wy + g.wh * (k + .5) / 9, off = (t * 12 + k * 40) % 60; ctx.beginPath(); for (let x = -60 + off; x < W; x += 60) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y - 5, x + 20, y); } ctx.stroke(); }
        // continents
        ctx.save(); ctx.beginPath(); ctx.rect(0, g.wy - 4, W, g.wh + 30); ctx.clip();
        const circ = (c, extra, dx, dy) => { const x = g.wx + c[0] * g.ww + dx, y = g.wy + c[1] * g.wh + dy, r = c[2] * g.S + extra; ctx.moveTo(x + r, y); ctx.arc(x, y, Math.max(1, r), 0, 7); };
        const ay0 = g.wy + g.wh * .91, wav = (x) => ay0 + Math.sin(x / 38) * 6 + Math.sin(x / 13) * 3;
        ctx.fillStyle = 'rgba(0,40,110,.25)'; ctx.beginPath(); ctx.moveTo(g.wx + 20, H); for (let x = g.wx + 20; x <= g.wx + g.ww - 20; x += 8) ctx.lineTo(x, wav(x) + 6); ctx.lineTo(g.wx + g.ww - 20, H); ctx.fill();
        ctx.fillStyle = '#f4fbff'; ctx.beginPath(); ctx.moveTo(g.wx + 20, H); for (let x = g.wx + 20; x <= g.wx + g.ww - 20; x += 8) ctx.lineTo(x, wav(x)); ctx.lineTo(g.wx + g.ww - 20, H); ctx.fill();
        ctx.fillStyle = '#cfeaff'; for (let x = g.wx + 50; x < g.wx + g.ww - 40; x += 70) { ctx.beginPath(); ctx.moveTo(x, wav(x) + 14); ctx.lineTo(x + 12, wav(x) + 4); ctx.lineTo(x + 24, wav(x) + 14); ctx.fill(); }
        for (const name in LAND) {
          const L = LAND[name], ice = false;
          ctx.fillStyle = 'rgba(0,40,110,.25)'; ctx.beginPath(); L.forEach(c => circ(c, 3, 0, 6)); ctx.fill();
          ctx.fillStyle = ice ? '#e8f6ff' : '#ffe2a0'; ctx.beginPath(); L.forEach(c => circ(c, 4, 0, 0)); ctx.fill();
          ctx.fillStyle = ice ? '#ffffff' : (name === 'Africa' ? '#9ad35a' : name === 'Oceania' ? '#f2b45a' : '#6fcf6a'); ctx.beginPath(); L.forEach(c => circ(c, -c[2] * g.S * .22, 0, -2)); ctx.fill();
        }
        ctx.restore();
        // clouds
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        for (const c of clouds) { c[0] = (c[0] + c[3] * .016 + 1.2) % 1.2; const x = c[0] * W * 1.1 - W * .1, y = g.wy + c[1] * g.wh, s = c[2] * Math.min(30, g.S * .05); ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.arc(x + s, y + 3, s * .8, 0, 7); ctx.arc(x - s, y + 4, s * .7, 0, 7); ctx.fill(); }
        if (!R) return;
        // route
        const pts = [R.base, ...R.stations].map(spotXY);
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4; ctx.setLineDash([2, 12]); ctx.lineCap = 'round'; ctx.beginPath();
        pts.forEach((p, i) => { if (!i) ctx.moveTo(p[0], p[1]); else { const q = pts[i - 1]; ctx.quadraticCurveTo((p[0] + q[0]) / 2, Math.min(p[1], q[1]) - 30, p[0], p[1]); } });
        ctx.stroke(); ctx.setLineDash([]);
        // base camp
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '26px system-ui'; ctx.fillText('⛺', pts[0][0], pts[0][1]);
        const nr = Math.max(17, Math.min(26, g.S * .045));
        R.stations.forEach((s, i) => {
          const [x, y] = pts[i + 1], cur = i === R.i, T = TOPICS[s.t], pul = cur ? 1 + Math.sin(t * 5) * .08 : 1;
          if (cur) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(x, y, nr * (1.5 + Math.sin(t * 4) * .15), 0, 7); ctx.fill(); }
          ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(x, y + 4, nr * pul, 0, 7); ctx.fill();
          ctx.fillStyle = s.done ? (s.done === 'ok' ? '#3ee07a' : '#ffb84d') : '#fff'; ctx.beginPath(); ctx.arc(x, y, nr * pul, 0, 7); ctx.fill();
          ctx.strokeStyle = T[2]; ctx.lineWidth = 4; ctx.stroke();
          ctx.font = `${nr * 1.05}px system-ui`; ctx.fillText(s.done === 'ok' ? '✅' : T[0], x, y + 1);
        });
        // hero hop
        const h = R.hero; h.t = Math.min(1, h.t + dt / 950);
        const e = h.t < .5 ? 4 * h.t * h.t * h.t : 1 - Math.pow(-2 * h.t + 2, 3) / 2;
        const [ax, ay] = spotXY(h.from), [bx, by] = spotXY(h.to);
        const hx = ax + (bx - ax) * e, hy = ay + (by - ay) * e - Math.sin(e * Math.PI) * Math.min(160, 60 + Math.hypot(bx - ax, by - ay) * .3) - nr * 1.6 + Math.sin(t * 3) * 3;
        if (h.t < 1 && Math.random() < .5) parts.push({ x: hx, y: hy + 20, vx: (Math.random() - .5) * 1.5, vy: 1, g: 0, life: .8, dec: .03, s: 4, rot: 0, vr: .2, col: '#fff', star: 1 });
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hx, hy - 10); ctx.lineTo(hx, hy + 8); ctx.stroke();
        ctx.font = '30px system-ui'; ctx.fillText('🎈', hx, hy - 30);
        const hg = ctx.createRadialGradient(hx, hy + 14, 2, hx, hy + 14, 24); hg.addColorStop(0, heroCol); hg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy + 14, 24, 0, 7); ctx.fill();
        ctx.font = '30px system-ui'; ctx.fillText(hero, hx, hy + 14);
      }

      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(50, now - (last || now)); last = now;
        if (paused) return;
        clock += dt;
        if (timers.length) { const due = timers.filter(x => x.at <= clock); timers = timers.filter(x => x.at > clock); due.forEach(x => x.fn()); }
        draw(dt); drawFx();
      }
      on(window, 'resize', resize);
      on(document, 'visibilitychange', () => { paused = document.hidden; last = 0; });
      on(window, 'keydown', (e) => {
        if (!keyMap) return;
        const k = e.key === 'Spacebar' ? ' ' : e.key;
        if (keyMap(k)) e.preventDefault();
      });
      resize(); showStart(); raf = requestAnimationFrame(frame);
      return {
        destroy() {
          cancelAnimationFrame(raf); raf = 0; timers = []; parts = []; drag = null;
          offs.forEach(f => f()); offs.length = 0; wrap.remove(); R = null; C = null;
        }
      };
    }
  });
})();
