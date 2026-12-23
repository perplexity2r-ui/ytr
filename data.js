// Dark Side Moon — справочные таблицы (ресурсы, крафт, строительство)
const RES = {
  stone:{name:'Лунный камень',icon:'🪨',w:2,desc:'Серый булыжник с блеском — основа стройматериалов. Буровая / поляна.'},
  metal:{name:'Обломки металла',icon:'🔩',w:3,desc:'Ржавые пластины и шестерни. Сепаратор, сбор с кораблей.'},
  crystal:{name:'Сапфировый кристалл',icon:'💎',w:1,desc:'Голубые светящиеся осколки — электроника и оружие.'},
  sand:{name:'Песчаный кремний',icon:'⏳',w:2,desc:'Мелкий песок с искрами — стекло и полупроводники.'},
  slime:{name:'Органическая слизь',icon:'🟢',w:2,desc:'Зелёная липкая масса — пластик, герметики, паста. С туш мобов.'},
  ice:{name:'Водяной лёд',icon:'🧊',w:3,desc:'Прозрачный лёд — источник воды и кислорода. Клик: растопить (+вода).'},
  cell:{name:'Энергетическая ячейка',icon:'🔋',w:1,desc:'Батарейка. Клик: +300 энергии скафандра.'},
  alloy:{name:'Редкий сплав',icon:'⬛',w:4,desc:'Чёрный металл — броня и оружейные стволы. Трофей големов.'},
  plastic:{name:'Пластиковые панели',icon:'🧱',w:2,desc:'Основной стройматериал. Компрессор пластика.'},
  glass:{name:'Стекло',icon:'🪟',w:2,desc:'Прозрачные пластины — окна, панели. Стеклодувная станция.'},
  wire:{name:'Медный провод',icon:'🧵',w:1,desc:'Для электрических сетей. Плавильная печь.'},
  foam:{name:'Герметизирующая пена',icon:'🫧',w:2,desc:'Герметик для стыков. Химический синтезатор.'},
  thermal:{name:'Термальный кристалл',icon:'🔥',w:3,desc:'Красный горячий камень — термальные генераторы.'},
  radsand:{name:'Радиоактивный песок',icon:'☢️',w:3,desc:'Светящийся зелёный песок — топливо радиоизопов. ОПАСНО.'},
  rod:{name:'Армирующий стержень',icon:'🏗️',w:3,desc:'Укрепление стен и фундамента. Плавильная печь.'},
  tapeRes:{name:'Изолирующая лента',icon:'🎞️',w:1,desc:'Изоляция проводов и временный ремонт. Ткацкий станок.'},
  filterEl:{name:'Фильтрующий элемент',icon:'🧪',w:2,desc:'Очистка воздуха и воды. Химический синтезатор.'},
  legAlloy:{name:'Легендарный сплав',icon:'🌟',w:4,desc:'Сияющий металл золотых големов (бесконечный режим).'},
};
// Клик по ресурсу в рюкзаке
const RES_USE = {
  ice:{food:0,water:45,msg:'Вы растопили лёд: +45 воды'},
  slime:{food:35,water:-10,msg:'Сырая слизь: +35 сытости, -10 воды. Гадость, но жить можно.'},
  crystal:{energy:60,msg:'Кристалл поделился зарядом: +60 энергии скафандра'},
  cell:{energy:300,msg:'Ячейка вставлена: +300 энергии скафандра'},
};

// Крафт: cost — ресурсы/предметы, time — сек (по ТЗ), energy — эл скафандра
const CRAFTS = [
 // Защита и медицина
 {id:'nano_paste',cat:'Защита и медицина',name:'Нано-паста',icon:'💉',cost:{metal:2,slime:1},time:10,energy:0,desc:'+150 ХП скафандру. Спасает при разгерметизации!',use:'healSuit'},
 {id:'seal_tape',cat:'Защита и медицина',name:'Герметизирующая лента',icon:'🩹',cost:{slime:1,plastic:1},time:8,energy:0,desc:'+50 ХП скафандру (эффект 5 мин).',use:'sealSuit'},
 {id:'regen',cat:'Защита и медицина',name:'Регенератор тканей',icon:'❤️‍🩹',cost:{metal:3,crystal:1,cell:1},time:30,energy:20,desc:'+50 ХП игроку за 5 сек.',use:'regenHp'},
 {id:'survival',cat:'Защита и медицина',name:'Набор для выживания',icon:'🎒',cost:{ice:1,stone:2,slime:1},time:15,energy:0,desc:'+100 сытости и +100 воды всем сразу.',use:'survival'},
 {id:'medkit',cat:'Защита и медицина',name:'Аптечка (большая)',icon:'🧰',cost:{slime:2,metal:1,cell:1},time:20,energy:10,desc:'+200 ХП игроку за 10 сек.',use:'bigHeal'},
 {id:'lead_cloak',cat:'Защита и медицина',name:'Свинцовая накидка',icon:'🦺',cost:{metal:6,slime:2,alloy:1},time:30,energy:0,desc:'Броня: -90% радиационного урона. Надевается из рюкзака.',use:'equip:cloak'},
 // Инструменты
 {id:'welder',cat:'Инструменты',name:'Сварочный луч',icon:'⚡',cost:{metal:4,alloy:1,cell:2},time:40,energy:0,desc:'Ремонт блоков (+50 ХП) через панель станции [E]. 3 эл/сварка.',use:'tool'},
 {id:'scanner',cat:'Инструменты',name:'Диагностический сканер',icon:'📡',cost:{metal:2,crystal:1,cell:1},time:25,energy:5,desc:'[X] — свойства ближайших объектов и метки мобов на миникарте.',use:'tool'},
 {id:'radio',cat:'Инструменты',name:'Радиопередатчик',icon:'📻',cost:{metal:2,plastic:1,cell:1},time:15,energy:2,desc:'Голосовая связь (100 м). Открывает канал с торговыми кораблями.',use:'tool'},
 {id:'multitool',cat:'Инструменты',name:'Мультитул',icon:'🔧',cost:{metal:4,alloy:1},time:30,energy:0,desc:'Добыча ×2 быстрее, демонтаж возвращает 75% ресурсов.',use:'tool'},
 {id:'detector',cat:'Инструменты',name:'Детектор ресурсов',icon:'🧭',cost:{metal:2,crystal:1,cell:1},time:20,energy:10,desc:'Включённый — залежи видны на экране и карте. 10 эл/сек.',use:'equip:detector'},
 // Транспорт и хранение
 {id:'antigrav',cat:'Транспорт',name:'Антигравитационная платформа',icon:'🛸',cost:{metal:8,alloy:4,cell:5},time:90,energy:20,desc:'Дрон-носитель: +8 слотов, сам собирает выпавший лут.',use:'equip:drone'},
 {id:'cart',cat:'Транспорт',name:'Ручная тележка',icon:'🛒',cost:{metal:4,plastic:2},time:20,energy:0,desc:'+10 слотов рюкзака, но -20% скорости. Надевается из рюкзака.',use:'equip:cart'},
 // Оружие
 {id:'acoustic',cat:'Оружие',name:'Акустический излучатель',icon:'🔊',cost:{metal:3,sand:2,cell:2},time:45,energy:25,desc:'Оглушение врагов вокруг на 10 сек. Клавиша [1].',use:'weapon'},
 {id:'holo',cat:'Оружие',name:'Тактический голопроектор',icon:'👻',cost:{metal:2,crystal:1,cell:3},time:50,energy:30,desc:'Невидимость для мобов на 5 сек. Клавиша [2].',use:'weapon'},
 {id:'revolver',cat:'Оружие',name:'Лазерный револьвер',icon:'🔫',cost:{metal:5,alloy:2,cell:4},time:60,energy:75,desc:'Урон 250, магазин 6, перезарядка 5 сек [R]. Клавиша [3].',use:'weapon'},
 {id:'gravgun',cat:'Оружие',name:'Гравитационная винтовка',icon:'🚀',cost:{metal:8,alloy:3,cell:6,crystal:2},time:120,energy:200,desc:'Урон 750 по площади, тяжёлая имба. Клавиша [4].',use:'weapon'},
 {id:'katana',cat:'Оружие',name:'Нано-катана',icon:'🗡️',cost:{metal:4,alloy:2,crystal:3},time:120,energy:30,desc:'Бесшумное ближнее: 250 урона. Клавиша [5].',use:'weapon'},
 // Одноразовые приманки
 {id:'decoy',cat:'Инструменты',name:'Акустическая приманка',icon:'🎵',cost:{metal:2,cell:1,slime:1},time:20,energy:10,desc:'Шум шагов на 30 сек — мобы идут на звук. Клавиша [G].',use:'decoy'},
 {id:'flare',cat:'Инструменты',name:'Сигнальная ракета',icon:'🎆',cost:{metal:1,sand:1,cell:1},time:15,energy:10,desc:'Все мобы в радиусе 100 м бегут на вспышку 10 сек. [T].',use:'flare'},
 // Секрет
 {id:'exo',cat:'Секретно (101 день)',name:'Экзоскелет «Колосс»',icon:'🤖',cost:{legAlloy:3,alloy:6,crystal:4,cell:6,metal:8},time:180,energy:100,desc:'СЕКРЕТНЫЙ КРАФТ за 101 день: +50% защиты, −50% урона.',use:'equip:exo',secret:true},
];

// Имена предметов крафта (для рюкзака)
const ITEM_NAMES = {};
CRAFTS.forEach(c=>ITEM_NAMES[c.id]={name:c.name,icon:c.icon,desc:c.desc,use:c.use});

// Строительство [B]: cost, time(сек по ТЗ), hp, herm, ePerSec, prio(1 жизнь..6 прочее), w,h(px), solid, kind
const BUILDS = [
 {id:'wall',name:'Стена базовая 1×1',icon:'🧱',cat:'Стены и пол',cost:{plastic:4,metal:2},time:15,hp:200,w:40,h:40,solid:true,kind:'wall',desc:'Лёгкая стена.'},
 {id:'wallR',name:'Укреплённая стена',icon:'🛡️',cat:'Стены и пол',cost:{plastic:4,metal:4,alloy:1},time:25,hp:500,w:40,h:40,solid:true,kind:'wall',desc:'Прочная стена.'},
 {id:'wallH',name:'Герметичная стена',icon:'🔒',cat:'Стены и пол',cost:{plastic:4,metal:2,foam:1},time:30,hp:300,w:40,h:40,solid:true,kind:'wallH',herm:true,desc:'Для гермозон.'},
 {id:'glassW',name:'Стеклянная стена (окно)',icon:'🪟',cat:'Стены и пол',cost:{glass:2,plastic:2,foam:1},time:20,hp:150,w:40,h:40,solid:true,kind:'glassW',herm:true,desc:'Пропускает свет, герметична.'},
 {id:'corner',name:'Угловой блок',icon:'📐',cat:'Стены и пол',cost:{plastic:3,metal:2},time:15,hp:200,w:40,h:40,solid:true,kind:'wall',desc:'Для поворотов.'},
 {id:'column',name:'Колонна',icon:'🏛️',cat:'Стены и пол',cost:{alloy:2,metal:4},time:20,hp:800,w:40,h:40,solid:true,kind:'column',desc:'Опора. Очень прочная.'},
 {id:'found',name:'Фундамент',icon:'⬜',cat:'Стены и пол',cost:{plastic:4,metal:2},time:15,hp:400,w:40,h:40,solid:false,kind:'floor',floor:true,desc:'Основа базы.'},
 {id:'floorH',name:'Герметичный пол',icon:'🔩',cat:'Стены и пол',cost:{plastic:4,foam:2},time:20,hp:300,w:40,h:40,solid:false,kind:'floorH',floor:true,herm:true,desc:'Не пропускает снизу.'},
 {id:'stairs',name:'Лестница',icon:'🪜',cat:'Стены и пол',cost:{metal:4,plastic:2},time:20,hp:250,w:40,h:40,solid:false,kind:'stairs',floor:true,desc:'Подъём наверх (ускорение прыжка).'},
 {id:'rail',name:'Перила',icon:'🚧',cat:'Стены и пол',cost:{metal:2,plastic:1},time:10,hp:100,w:40,h:12,solid:false,kind:'rail',floor:true,desc:'Безопасность.'},
 {id:'door',name:'Дверь обычная',icon:'🚪',cat:'Двери и шлюзы',cost:{plastic:2,metal:2},time:15,hp:150,w:40,h:40,solid:true,kind:'door',door:true,desc:'Открывается при подходе.'},
 {id:'doorR',name:'Дверь укреплённая',icon:'🚪',cat:'Двери и шлюзы',cost:{metal:4,alloy:1},time:25,hp:400,w:40,h:40,solid:true,kind:'door',door:true,desc:'Прочная дверь.'},
 {id:'doorH',name:'Гермодверь 1×2',icon:'🔐',cat:'Двери и шлюзы',cost:{metal:4,alloy:2,foam:2,cell:1},time:45,hp:350,w:40,h:80,solid:true,kind:'doorH',door:true,herm:true,e:5,prio:2,desc:'Герметичная. 5 эл/сек, открытие 10 эл.'},
 {id:'airlock',name:'Шлюзовая камера 2×2',icon:'🌀',cat:'Двери и шлюзы',cost:{metal:8,plastic:4,foam:4,cell:2},time:60,hp:400,w:80,h:80,solid:true,kind:'doorH',door:true,herm:true,e:10,prio:2,desc:'Гермозона-шлюз. 10 эл/сек.'},
 {id:'hatch',name:'Аварийный люк',icon:'🕳️',cat:'Двери и шлюзы',cost:{metal:3,alloy:1,foam:1},time:30,hp:300,w:40,h:40,solid:true,kind:'doorH',door:true,herm:true,manual:true,desc:'Ручной [E], герметичен.'},
 {id:'shelf',name:'Полка навесная',icon:'📚',cat:'Мебель',cost:{plastic:2,metal:1},time:10,hp:100,w:40,h:20,solid:false,kind:'furn',floor:true,storage:3,desc:'Хранит 3 предмета: +3 слота базы.'},
 {id:'rack',name:'Стеллаж напольный',icon:'🗄️',cat:'Мебель',cost:{plastic:4,metal:3},time:15,hp:200,w:80,h:40,solid:true,kind:'furn',storage:9,desc:'Хранит 9 предметов: +9 слотов базы.'},
 {id:'chest',name:'Сундук большой',icon:'🧰',cat:'Мебель',cost:{metal:6,alloy:2,crystal:1},time:20,hp:300,w:60,h:40,solid:true,kind:'chest',desc:'20 слотов. Доступ [E].'},
 {id:'bed',name:'Кровать',icon:'🛏️',cat:'Мебель',cost:{plastic:4,slime:2,metal:2},time:20,hp:150,w:40,h:80,solid:true,kind:'bed',desc:'Сон: +ХП, скип ночи. Нужна гермозона.'},
 {id:'lamp',name:'Осветительный столб',icon:'💡',cat:'Мебель',cost:{metal:2,glass:1,cell:1},time:10,hp:100,w:20,h:20,solid:true,kind:'lamp',e:5,prio:5,light:170,desc:'Светит на 10 м. 5 эл/сек.'},
 {id:'flood',name:'Прожектор',icon:'🔦',cat:'Мебель',cost:{metal:3,glass:2,cell:2},time:20,hp:150,w:30,h:30,solid:true,kind:'lamp',e:15,prio:5,light:320,desc:'Светит на 30 м узким лучом. 15 эл/сек.'},
 {id:'alarm',name:'Сигнализация (звуковая)',icon:'🚨',cat:'Мебель',cost:{metal:3,cell:1,crystal:1},time:20,hp:150,w:30,h:30,solid:true,kind:'alarm',e:3,prio:3,desc:'Отвлекает мобов в радиусе 20 м. 3 эл/сек.'},
 {id:'camera',name:'Камера наблюдения',icon:'📷',cat:'Мебель',cost:{metal:2,glass:1,crystal:1,cell:1},time:25,hp:120,w:24,h:24,solid:true,kind:'camera',e:8,prio:3,desc:'Радиус обзора 50 м. 8 эл/сек.'},
 {id:'monitor',name:'Экран монитора',icon:'🖥️',cat:'Мебель',cost:{plastic:3,crystal:2,wire:2},time:30,hp:150,w:60,h:40,solid:true,kind:'monitor',e:10,prio:3,desc:'Отображает 4 камеры на миникарте.'},
 {id:'autodoor',name:'Автоматическая дверь',icon:'🚪',cat:'Мебель',cost:{metal:2,crystal:1,cell:1},time:20,hp:200,w:40,h:40,solid:true,kind:'door',door:true,e:2,prio:2,desc:'Открывается при подходе. 2 эл/сек.'},
 {id:'solar',name:'Солнечная панель (базовая)',icon:'☀️',cat:'Энергия',cost:{plastic:4,glass:2,cell:2},time:40,hp:200,w:80,h:60,solid:true,kind:'solar',gen:10,desc:'+10 эл/сек только днём.'},
 {id:'solar2',name:'Солнечная панель (улучш.)',icon:'🌞',cat:'Энергия',cost:{plastic:6,glass:4,cell:4,alloy:1},time:60,hp:300,w:100,h:70,solid:true,kind:'solar',gen:20,desc:'+20 эл/сек днём.'},
 {id:'thermalG',name:'Термальный генератор',icon:'♨️',cat:'Энергия',cost:{metal:6,alloy:3,cell:4,thermal:2},time:90,hp:400,w:80,h:60,solid:true,kind:'thermalG',gen:25,fuel:'thermal',desc:'+25 эл/сек. Расход 1 терм. кристалл/час.'},
 {id:'radioG',name:'Радиоизотопный генератор',icon:'☢️',cat:'Энергия',cost:{metal:8,alloy:4,cell:6,radsand:5},time:120,hp:400,w:80,h:60,solid:true,kind:'radioG',gen:15,fuel:'radsand',desc:'+15 эл/сек. Расход 1 рад. песок/час.'},
 {id:'battS',name:'Малая батарея',icon:'🔋',cat:'Энергия',cost:{metal:4,cell:2},time:30,hp:250,w:50,h:50,solid:true,kind:'battery',cap:1000,out:50,desc:'Ёмкость 1000 эл, отдача 50 эл/сек.'},
 {id:'battM',name:'Средняя батарея',icon:'🔋',cat:'Энергия',cost:{metal:6,cell:4,alloy:2},time:50,hp:400,w:70,h:60,solid:true,kind:'battery',cap:3000,out:100,desc:'Ёмкость 3000 эл, отдача 100 эл/сек.'},
 {id:'battL',name:'Большая батарея',icon:'🪫',cat:'Энергия',cost:{metal:10,cell:8,alloy:4,crystal:2},time:80,hp:600,w:90,h:70,solid:true,kind:'battery',cap:8000,out:200,desc:'Ёмкость 8000 эл, отдача 200 эл/сек.'},
 {id:'distrib',name:'Распределительный щиток',icon:'🎛️',cat:'Энергия',cost:{metal:4,cell:2,crystal:1},time:40,hp:300,w:60,h:40,solid:true,kind:'distrib',hub:true,desc:'Сеть в радиусе ~45 м, до 10 потребителей. Ставьте цепочкой!'},
 {id:'wireline',name:'Медный провод (5 ед.)',icon:'🧵',cat:'Энергия',cost:{wire:1},time:5,hp:50,w:40,h:10,solid:false,kind:'furn',floor:true,desc:'Линия 100 эл/сек. Декор.'},
 {id:'o2gen',name:'Генератор кислорода',icon:'🫧',cat:'Жизнеобеспечение',cost:{metal:4,crystal:2,cell:3},time:60,hp:300,w:70,h:60,solid:true,kind:'o2gen',e:20,prio:1,desc:'Кислород в гермозону (до 100 м³). Расход льда.'},
 {id:'co2f',name:'Фильтр CO₂',icon:'🌬️',cat:'Жизнеобеспечение',cost:{metal:3,plastic:2,cell:1,filterEl:2},time:50,hp:250,w:60,h:50,solid:true,kind:'co2f',e:10,prio:1,desc:'Очищает воздух. Нужны фильтрующие элементы.'},
 {id:'heater',name:'Обогреватель',icon:'🌡️',cat:'Жизнеобеспечение',cost:{metal:3,thermal:2,cell:1},time:40,hp:250,w:50,h:40,solid:true,kind:'heater',e:15,prio:1,desc:'+20°C рядом. 15 эл/сек.'},
 {id:'condenser',name:'Конденсатор влаги',icon:'💧',cat:'Жизнеобеспечение',cost:{metal:2,plastic:1,crystal:1},time:30,hp:200,w:50,h:50,solid:true,kind:'condenser',e:5,prio:1,desc:'Вода из воздуха (лёд редко). 5 эл/сек.'},
 {id:'repairSt',name:'Станция починки скафандров',icon:'🩹',cat:'Жизнеобеспечение',cost:{metal:6,plastic:3,cell:2},time:60,hp:400,w:80,h:60,solid:true,kind:'repairSt',e:0,prio:1,desc:'[E] рядом: ремонт скафандра до 100% за 10 сек, 100 эл.'},
 {id:'pressSens',name:'Датчик давления',icon:'🧭',cat:'Жизнеобеспечение',cost:{metal:2,crystal:1,plastic:1},time:20,hp:100,w:30,h:30,solid:true,kind:'sensor',e:2,prio:3,desc:'Сигналит об утечке гермозоны.'},
 {id:'leakSens',name:'Датчик утечки',icon:'🔍',cat:'Жизнеобеспечение',cost:{metal:2,slime:1},time:18,hp:100,w:30,h:30,solid:true,kind:'sensor',e:2,prio:3,desc:'Отмечает место разрыва на карте.'},
 // Станции добычи/переработки
 {id:'drill',name:'Буровая установка',icon:'⛏️',cat:'Станции добычи',cost:{metal:4,plastic:2,cell:1},time:30,hp:300,w:70,h:60,solid:true,kind:'drill',e:30,prio:4,prod:{cycle:10,out:'stone',node:'stone'},desc:'Лунный камень. Ставить на залежи камня (кратер/поляна). 30 эл/сек.'},
 {id:'separator',name:'Магнитный сепаратор',icon:'🧲',cat:'Станции добычи',cost:{metal:3,cell:1,wire:1},time:25,hp:300,w:70,h:60,solid:true,kind:'separator',e:20,prio:4,prod:{cycle:15,out:'metal',node:'metal'},desc:'Обломки металла у залежей/кораблей. 20 эл/сек.'},
 {id:'extractor',name:'Экстрактор кристаллов',icon:'💎',cat:'Станции добычи',cost:{metal:4,crystal:2,cell:2},time:40,hp:300,w:70,h:60,solid:true,kind:'extractor',e:40,prio:4,prod:{cycle:20,out:'crystal',node:'crystal'},desc:'Сапфировые кристаллы только в Лесу теней на жиле. 40 эл/сек.'},
 {id:'sandfilter',name:'Песочный фильтр',icon:'🏖️',cat:'Станции добычи',cost:{metal:3,plastic:2,cell:1},time:25,hp:250,w:70,h:50,solid:true,kind:'sandfilter',e:15,prio:4,prod:{cycle:10,out:'sand',node:'sand'},desc:'Песочный кремний на берегУ моря. 15 эл/сек.'},
 {id:'icedrill',name:'Ледяной бур',icon:'🧊',cat:'Станции добычи',cost:{metal:4,plastic:1,cell:1},time:30,hp:300,w:70,h:60,solid:true,kind:'icedrill',e:25,prio:4,prod:{cycle:12,out:'ice',node:'ice'},desc:'Водяной лёд в Ледяных пещерах. 25 эл/сек.'},
 {id:'processor',name:'Переработчик биомассы',icon:'♻️',cat:'Станции добычи',cost:{metal:3,plastic:2},time:20,hp:200,w:60,h:50,solid:true,kind:'processor',e:0,prio:6,prod:{cycle:5,out:'slime'},desc:'Переносной: перерабатывает туши мобов в слизь. 0 эл.'},
 {id:'smelter',name:'Плавильная печь',icon:'🔥',cat:'Станции переработки',cost:{metal:5,stone:2,cell:1},time:40,hp:400,w:80,h:60,solid:true,kind:'smelter',e:50,prio:4,prod:{cycle:5,modes:{wire:{inp:{metal:1},out:'wire'},rod:{inp:{metal:2},out:'rod'}},mode:'wire'},desc:'Медный провод / армирующий стержень из металла. 50 эл/сек.'},
 {id:'compressor',name:'Компрессор пластика',icon:'🧱',cat:'Станции переработки',cost:{metal:4,plastic:1,cell:1},time:35,hp:350,w:80,h:60,solid:true,kind:'compressor',e:30,prio:4,prod:{cycle:8,inp:{slime:1,sand:1},out:'plastic',outN:2},desc:'Пластиковые панели ×2 (слизь+кремний). 30 эл/сек.'},
 {id:'glassSt',name:'Стеклодувная станция',icon:'🪟',cat:'Станции переработки',cost:{metal:4,sand:2,cell:1},time:40,hp:350,w:80,h:60,solid:true,kind:'glassSt',e:40,prio:4,prod:{cycle:10,inp:{sand:2,metal:1},out:'glass',outN:2},desc:'Стекло ×2 (кремний+металл). 40 эл/сек.'},
 {id:'chem',name:'Химический синтезатор',icon:'⚗️',cat:'Станции переработки',cost:{metal:4,glass:1,cell:2},time:45,hp:350,w:80,h:60,solid:true,kind:'chem',e:35,prio:4,prod:{cycle:12,modes:{foam:{inp:{slime:1,stone:1},out:'foam'},filterEl:{inp:{sand:1,slime:1},out:'filterEl'}},mode:'foam'},desc:'Герметизирующая пена / фильтрующий элемент. 35 эл/сек.'},
 {id:'loom',name:'Ткацкий станок',icon:'🧶',cat:'Станции переработки',cost:{metal:3,plastic:2,cell:1},time:30,hp:300,w:70,h:50,solid:true,kind:'loom',e:20,prio:4,prod:{cycle:6,inp:{slime:1,plastic:1},out:'tapeRes'},desc:'Изолирующая лента (слизь+пластик). 20 эл/сек.'},
 {id:'assembler',name:'Ассемблер электроники',icon:'🔌',cat:'Станции переработки',cost:{metal:5,crystal:1,cell:1},time:50,hp:400,w:80,h:60,solid:true,kind:'assembler',e:60,prio:4,prod:{cycle:15,inp:{metal:1,crystal:1},out:'cell'},desc:'Энергетическая ячейка (металл+кристалл). 60 эл/сек.'},
];
const BUILD_MAP={}; BUILDS.forEach(b=>BUILD_MAP[b.id]=b);
const BUILD_CATS=[...new Set(BUILDS.map(b=>b.cat))];
const CRAFT_CATS=[...new Set(CRAFTS.map(c=>c.cat))];
const MOBTYPES={
 crab:{name:'Каменный краб',hp:350,suit:30,dmg:60,speed:88,r:20,color:'#9a8f7a',drop:{stone:2,slime:1},desc:'Притворяется камнем'},
 golem:{name:'Сапфировый голем',hp:1200,suit:80,dmg:150,speed:46,r:30,color:'#4da3ff',drop:{crystal:2,alloy:1,slime:1},desc:'Медленный, роняет редкий сплав'},
 eagle:{name:'Металлический орёл',hp:200,suit:40,dmg:120,speed:150,r:18,color:'#c0c6d4',drop:{cell:1,slime:1},desc:'Атакует с воздуха'},
 shark:{name:'Песчаная акула',hp:700,suit:100,dmg:100,speed:125,r:28,color:'#c9b183',drop:{slime:3,sand:1},desc:'Быстрая в воде'},
 night:{name:'Ночная тварь',hp:200,suit:20,dmg:10,speed:135,r:13,color:'#7b5cff',drop:{slime:1},desc:'Рой до 10 особей'},
 goldgolem:{name:'Золотой голем (элитный)',hp:3000,suit:120,dmg:220,speed:58,r:34,color:'#ffd24d',drop:{legAlloy:2,crystal:3,alloy:2},desc:'Легендарный сплав'},
 boss:{name:'Пожиратель кристаллов',hp:5000,suit:150,dmg:250,speed:52,r:48,color:'#57c7ff',drop:{alloy:6,crystal:6,thermal:2},desc:'Сердечник аномалии'},
};
