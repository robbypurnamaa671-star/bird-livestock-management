// Beginner-level educational content. General guidance only: not veterinary advice,
// no medicines or doses, and no universal schedules.

export interface Block {
  h?: string
  p?: string[]
  list?: string[]
}
export interface Article {
  id: string
  category: 'Basics' | 'Housing & care' | 'Feeding & water' | 'Breeding & eggs' | 'Health & biosecurity'
  title: string
  summary: string
  blocks: Block[]
}

export const CATEGORIES: Article['category'][] = ['Basics', 'Housing & care', 'Feeding & water', 'Breeding & eggs', 'Health & biosecurity']

export const ARTICLES: Article[] = [
  {
    id: 'husbandry',
    category: 'Basics',
    title: 'Basic bird husbandry',
    summary: 'The daily routine that keeps a small flock healthy and productive.',
    blocks: [
      { p: ['Good husbandry is mostly consistency: the same feeding times, clean water every day, a dry and well-ventilated house, and a few minutes spent watching the birds. Most problems show early in behavior, appetite or droppings, long before birds look sick.'] },
      { h: 'A simple daily routine', list: ['Check and refill water first, then feed.', 'Look at every group: are birds active, eating, breathing normally?', 'Collect eggs at least once a day, more often in hot weather.', 'Remove wet or caked litter and spilled feed.', 'Check fences, doors and nets for gaps that predators could use.', 'Write down anything unusual: it helps you spot patterns later.'] },
      { h: 'Know your species', p: ['Chickens, ducks, quails, geese, turkeys and pigeons differ in space needs, feed, water access, temperament and breeding. Ducks and geese need water to dip their heads in; quails are small and flighty; pigeons usually raise their own young in pairs. Learn the basics for each species you keep.'] },
      { h: 'Records help', p: ['Keeping simple records of numbers, feed, eggs and health lets you see whether a change (new feed, new housing, hot weather) makes a difference, and gives a veterinarian useful information if birds fall ill.'] },
    ],
  },
  {
    id: 'housing',
    category: 'Housing & care',
    title: 'Housing and enclosure management',
    summary: 'Space, ventilation, litter, perches, nests and protection from predators.',
    blocks: [
      { h: 'What good housing provides', list: ['Shelter from rain, wind and direct midday sun.', 'Fresh air without cold drafts at bird level.', 'Dry floor or litter: wet litter leads to ammonia, foot problems and disease.', 'Enough space so birds can move, eat and drink without fighting.', 'Protection from predators such as dogs, cats, snakes, rats and birds of prey.'] },
      { h: 'Space', p: ['Crowding causes stress, pecking, dirty litter and faster spread of disease. Space needs differ a lot by species, age and system (cage, floor, free range). Check guidance for your species and local recommendations, and give more space in hot climates.'] },
      { h: 'Ventilation and heat', p: ['Ammonia smell at bird height means ventilation is too low or litter is too wet. Openings high on the walls let warm, moist air escape. In hot weather provide shade, airflow and extra water; birds panting with wings held away from the body are too hot.'] },
      { h: 'Litter, perches and nests', list: ['Use dry, absorbent litter (e.g. rice husks, wood shavings) and top up or replace wet patches.', 'Perching species such as chickens and turkeys rest better on perches; ducks and geese rest on the floor.', 'Provide clean nest boxes for laying birds, so eggs stay clean and are not stepped on.'] },
    ],
  },
  {
    id: 'feeding',
    category: 'Feeding & water',
    title: 'Feeding fundamentals',
    summary: 'Feed types for each life stage, and how to feed without waste.',
    blocks: [
      { p: ['Birds need a balanced diet with the right amount of energy, protein, vitamins and minerals for their species, age and purpose. Complete commercial feeds are formulated to provide this. Grains, corn and rice bran alone are not balanced and should be part of a planned diet, not the whole diet.'] },
      { h: 'Common feed stages', list: ['Starter: young birds, highest protein.', 'Grower: growing birds before laying or slaughter.', 'Layer: laying females; contains extra calcium for eggshells. Not suitable as the only feed for young growing birds.', 'Broiler / finisher: meat birds.', 'Breeder: breeding flocks, to support fertility and hatchability.'] },
      { h: 'Good practice', list: ['Follow the feed manufacturer\'s guidance for the species and age.', 'Change feeds gradually over several days.', 'Keep feeders at back height and fill them partly to reduce spillage.', 'Store feed dry, off the floor and away from rodents. Do not feed moldy feed.', 'Record feed given and, if possible, leftovers: sudden drops in eating are an early sign of illness.'] },
      { p: ['Grit and extra calcium (e.g. oyster shell) are used in some systems; ask your feed supplier or a veterinarian what suits your birds.'] },
    ],
  },
  {
    id: 'water',
    category: 'Feeding & water',
    title: 'Drinking water management',
    summary: 'Clean water every day is the cheapest health measure you have.',
    blocks: [
      { p: ['Birds drink more than they eat by weight, and much more in hot weather. Lack of water quickly reduces feeding, growth and egg production.'] },
      { list: ['Provide clean, fresh water at all times.', 'Clean drinkers regularly; slime and algae carry germs.', 'Place drinkers so birds cannot easily soil them, and so litter stays dry around them.', 'Waterfowl need water deep enough to dip their whole head, to keep eyes and nostrils clean.', 'In hot weather add extra drinkers and keep them in the shade.', 'Check automatic drinkers daily; a blocked line can leave birds without water.'] },
      { p: ['If you add anything to drinking water (vitamins, medicines, vaccines), follow the product label or your veterinarian exactly, and do not mix products unless told it is safe.'] },
    ],
  },
  {
    id: 'hygiene',
    category: 'Housing & care',
    title: 'Hygiene and sanitation',
    summary: 'Cleaning routines for houses, feeders, drinkers and equipment.',
    blocks: [
      { h: 'Routine cleaning', list: ['Daily: drinkers, remove wet litter, collect eggs.', 'Weekly (or as needed): feeders, nest material, perches, walkways.', 'Between batches: remove all litter, clean, wash, disinfect and dry the house before new birds arrive.'] },
      { h: 'Clean before you disinfect', p: ['Disinfectants work poorly on dirty surfaces. Remove dirt and manure first, wash with water and detergent, let it dry, and then disinfect following the product label. Allow the house to dry fully before restocking.'] },
      { h: 'Equipment', p: ['Clean and disinfect incubators, hatchers, egg trays, crates and transport boxes after each use. Shared equipment from other farms should be cleaned before it comes onto yours.'] },
    ],
  },
  {
    id: 'breeding',
    category: 'Breeding & eggs',
    title: 'Breeding fundamentals',
    summary: 'Choosing breeders, ratios, records and avoiding inbreeding.',
    blocks: [
      { list: ['Choose healthy, mature birds with good body condition and the traits you want to keep.', 'Feed breeders a breeder diet suited to the species.', 'Male-to-female ratios differ by species: pigeons and geese often pair, chickens and quails are kept with several females per male. Check guidance for your species.', 'Avoid pairing close relatives repeatedly; keep parent records so you can see relationships.', 'Record pairings, egg numbers, fertility and hatch results per breeding group to see which birds perform best.'] },
      { h: 'Fertility', p: ['Fertility can drop with age, heat stress, poor nutrition, overweight birds, too many or too few males, or illness. Candling eggs during incubation shows how many are fertile and developing.'] },
    ],
  },
  {
    id: 'eggs',
    category: 'Breeding & eggs',
    title: 'Egg handling and storage',
    summary: 'Collecting, cleaning, storing and selecting eggs for eating or hatching.',
    blocks: [
      { h: 'Collection', list: ['Collect eggs at least daily, more often in hot weather.', 'Clean nest boxes reduce dirty and cracked eggs.', 'Handle eggs with clean hands and put cracked eggs aside.'] },
      { h: 'Table eggs', p: ['Store eggs in a cool place, away from strong smells, and use older eggs first. Rules on washing eggs differ between countries; follow local food-safety guidance, especially if you sell eggs.'] },
      { h: 'Hatching eggs', list: ['Choose clean, normal-shaped eggs with sound shells; avoid very small, very large or cracked eggs.', 'Do not wash hatching eggs unless your guidance says so.', 'Store them cool (not in a fridge) and pointed end down, and set them within about a week for best results.', 'Turning stored eggs daily helps if storing for more than a few days.'] },
    ],
  },
  {
    id: 'incubation',
    category: 'Breeding & eggs',
    title: 'Incubation basics',
    summary: 'Temperature, humidity, turning, candling and hatching.',
    blocks: [
      { p: ['Incubation periods differ by species: for example chickens about 21 days, Japanese quail about 17–18, most ducks and turkeys about 28, Muscovy ducks about 35, geese about 28–35. Breed, egg storage and incubator conditions also change the timing.'] },
      { h: 'The main factors', list: ['Temperature: the most important factor. Use the setting from your incubator manual and species guidance, and check it with a reliable thermometer.', 'Humidity: affects how much moisture the egg loses. Requirements differ by species and stage.', 'Turning: eggs in most incubators need turning several times a day until the last few days before hatching ("lockdown").', 'Ventilation: developing embryos need fresh air.'] },
      { h: 'Candling', p: ['Shining a light through the egg in a dark room shows development. Clear eggs (infertile or not developing) and eggs with a blood ring can be removed so they do not spoil. Record how many you remove: the app counts them as unsuccessful eggs.'] },
      { h: 'Hatching', p: ['During lockdown stop turning and keep the incubator closed. Hatching can take a day or more. Move chicks to a warm, clean brooder once they are dry. Record the number hatched: hatch success = hatchlings ÷ eggs set × 100.'] },
    ],
  },
  {
    id: 'observation',
    category: 'Health & biosecurity',
    title: 'Bird health observation',
    summary: 'What healthy birds look like, and signs that need attention.',
    blocks: [
      { h: 'Healthy birds usually', list: ['Are alert and react to you.', 'Eat and drink normally.', 'Have bright eyes, clean nostrils and smooth feathers.', 'Breathe quietly with a closed beak (except in heat).', 'Have normal droppings for their species and diet.'] },
      { h: 'Signs to act on', list: ['Sitting apart, fluffed up, eyes closed.', 'Not eating or drinking, or a sudden drop in feed or water use.', 'Sneezing, wheezing, gasping, discharge from eyes or nostrils, swollen face.', 'Diarrhea or unusual color of droppings.', 'Lameness, wounds, swelling.', 'A sudden drop in egg production or thin/soft shells.', 'Any unexplained death, especially several in a short time.'] },
      { h: 'What to do', p: ['Separate sick birds, record what you see and when it started, and contact a veterinarian or local animal health service, especially for respiratory signs, sudden deaths or several sick birds. The app does not diagnose disease or suggest treatments; only use medicines prescribed by a veterinarian or as directed on a product label.'] },
    ],
  },
  {
    id: 'biosecurity',
    category: 'Health & biosecurity',
    title: 'Biosecurity',
    summary: 'Keeping disease out of your flock, and stopping it from spreading.',
    blocks: [
      { p: ['Biosecurity means the habits that stop germs from coming in on people, birds, equipment, vehicles, wild birds and rodents. Some bird diseases, such as avian influenza and Newcastle disease, spread fast, kill many birds and must be reported to authorities in many countries.'] },
      { list: ['Limit visitors, and keep a separate pair of boots or boot covers for the bird area.', 'Wash hands before and after handling birds.', 'Quarantine new birds away from your flock for a few weeks and watch them before mixing.', 'Keep wild birds, rodents and other animals away from feed and water.', 'Do not share equipment with other farms without cleaning it first.', 'Remove dead birds promptly and dispose of them as local rules require.', 'If many birds fall ill or die suddenly, stop moving birds and eggs and contact a veterinarian or animal health office immediately.'] },
      { h: 'Vaccination', p: ['Vaccines can be an important part of disease prevention, but which vaccines are needed, and when, depends on species, age, location and local disease risks. Ask a veterinarian or your local livestock service for a program suited to your birds. The app lets you record vaccinations and set reminders; it does not provide a universal schedule.'] },
    ],
  },
  {
    id: 'waste',
    category: 'Housing & care',
    title: 'Waste management',
    summary: 'Manure, litter and dead birds: handling them safely and usefully.',
    blocks: [
      { list: ['Store manure and used litter covered and away from water sources, houses and feed stores.', 'Composting manure properly reduces smell, flies and germs and makes a useful fertilizer; it can also be sold as a byproduct.', 'Control flies and rodents around manure piles.', 'Dispose of dead birds promptly by the methods your local rules allow (e.g. burial, composting, incineration). Never leave them where dogs or wild animals can reach them.', 'Record manure or byproduct sales as income in the app.'] },
    ],
  },
  {
    id: 'responsible',
    category: 'Basics',
    title: 'Responsible livestock management',
    summary: 'Welfare, planning, local rules and good neighbor practice.',
    blocks: [
      { h: 'Animal welfare', p: ['Birds should be free from hunger and thirst, discomfort, pain and disease, and fear, and able to behave normally. In practice: enough feed and water, good shelter, space, prompt care when ill, and gentle handling.'] },
      { h: 'Planning', list: ['Only keep as many birds as you can feed, house and care for well.', 'Plan for what happens to surplus males, older layers and unsold birds.', 'Budget for feed, housing, equipment and veterinary care, and track your actual costs.'] },
      { h: 'Rules and neighbors', p: ['Check local rules about keeping birds, selling eggs and meat, slaughter and reporting disease. Keep noise, smell and flies under control to stay on good terms with neighbors.'] },
      { h: 'Medicines', p: ['Only use veterinary medicines as prescribed or as the label says, and respect withdrawal periods before selling or eating eggs or meat from treated birds. Record every treatment.'] },
    ],
  },
]
