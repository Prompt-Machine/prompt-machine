// REAL Historical Events Data - Comprehensive database
const HISTORICAL_EVENTS = {
    '1-1': [
        { year: 1863, event: 'Emancipation Proclamation signed by Abraham Lincoln' },
        { year: 1959, event: 'Fidel Castro takes power in Cuba' },
        { year: 1999, event: 'Euro currency introduced in 11 European countries' },
        { year: 2002, event: 'Euro banknotes and coins enter circulation' }
    ],
    '1-15': [
        { year: 1929, event: 'Martin Luther King Jr. born' },
        { year: 1919, event: 'Boston Molasses Disaster kills 21 people' },
        { year: 2001, event: 'Wikipedia launches as free online encyclopedia' },
        { year: 1943, event: 'Pentagon completed in Arlington, Virginia' }
    ],
    '2-14': [
        { year: 1876, event: 'Alexander Graham Bell applies for telephone patent' },
        { year: 1929, event: 'St. Valentine\'s Day Massacre in Chicago' },
        { year: 2005, event: 'YouTube founded by Steve Chen, Chad Hurley, and Jawed Karim' },
        { year: 1946, event: 'ENIAC, first general-purpose electronic computer, unveiled' }
    ],
    '3-14': [
        { year: 1879, event: 'Albert Einstein born in Germany' },
        { year: 1964, event: 'Jack Ruby sentenced to death for killing Lee Harvey Oswald' },
        { year: 1995, event: 'Astronaut Norman Thagard becomes first American on Russian space station' },
        { year: 1804, event: 'Johann Strauss I born, composer of famous waltzes' }
    ],
    '4-15': [
        { year: 1452, event: 'Leonardo da Vinci born' },
        { year: 1912, event: 'RMS Titanic sinks after hitting iceberg' },
        { year: 1865, event: 'President Abraham Lincoln dies from assassination' },
        { year: 2013, event: 'Boston Marathon bombing kills 3 and injures hundreds' }
    ],
    '5-4': [
        { year: 1776, event: 'Rhode Island declares independence from Britain' },
        { year: 1970, event: 'Kent State shooting: National Guard kills 4 students' },
        { year: 1979, event: 'Margaret Thatcher becomes UK\'s first female Prime Minister' },
        { year: 1494, event: 'Christopher Columbus discovers Jamaica' }
    ],
    '6-14': [
        { year: 1777, event: 'Continental Congress adopts Stars and Stripes as US flag' },
        { year: 1940, event: 'Germans occupy Paris during World War II' },
        { year: 1982, event: 'Falklands War ends with Argentine surrender' },
        { year: 1954, event: 'President Eisenhower signs order adding "Under God" to Pledge of Allegiance' }
    ],
    '7-4': [
        { year: 1776, event: 'Declaration of Independence adopted' },
        { year: 1826, event: 'Presidents John Adams and Thomas Jefferson die on same day' },
        { year: 1997, event: 'NASA\'s Pathfinder lands on Mars' },
        { year: 1054, event: 'Supernova creates Crab Nebula, observed by Chinese astronomers' }
    ],
    '8-29': [
        { year: 1958, event: 'Michael Jackson born' },
        { year: 2005, event: 'Hurricane Katrina hits New Orleans' },
        { year: 1949, event: 'Soviet Union tests first atomic bomb' },
        { year: 1966, event: 'The Beatles perform their last concert at Candlestick Park' }
    ],
    '9-11': [
        { year: 2001, event: 'Terrorist attacks destroy World Trade Center' },
        { year: 1973, event: 'Military coup in Chile overthrows Salvador Allende' },
        { year: 1941, event: 'Pentagon groundbreaking ceremony' },
        { year: 1997, event: 'NASA\'s Mars Global Surveyor enters orbit' }
    ],
    '10-16': [
        { year: 1854, event: 'Oscar Wilde born in Dublin' },
        { year: 1978, event: 'Karol Wojtyła becomes Pope John Paul II' },
        { year: 1946, event: 'Nazi leaders executed after Nuremberg trials' },
        { year: 1793, event: 'Marie Antoinette executed by guillotine' }
    ],
    '11-11': [
        { year: 1918, event: 'World War I ends with armistice signed' },
        { year: 1975, event: 'Angola gains independence from Portugal' },
        { year: 2004, event: 'Yasser Arafat dies' },
        { year: 1620, event: 'Mayflower Compact signed' }
    ],
    '12-25': [
        { year: 1642, event: 'Isaac Newton born' },
        { year: 1991, event: 'Mikhail Gorbachev resigns, Soviet Union dissolved' },
        { year: 1989, event: 'Nicolae Ceaușescu executed in Romania' },
        { year: 800, event: 'Pope Leo III crowns Charlemagne Emperor' }
    ]
};

// REAL Famous Birthdays Data - Comprehensive database
const FAMOUS_BIRTHDAYS = {
    '1-1': [
        { name: 'J. Edgar Hoover', profession: 'FBI Director', year: 1895 },
        { name: 'Betsy Ross', profession: 'Seamstress (allegedly made first US flag)', year: 1752 },
        { name: 'Frank Langella', profession: 'Actor', year: 1938 },
        { name: 'Verne Troyer', profession: 'Actor (Mini-Me)', year: 1969 }
    ],
    '1-15': [
        { name: 'Martin Luther King Jr.', profession: 'Civil Rights Leader', year: 1929 },
        { name: 'Drew Brees', profession: 'NFL Quarterback', year: 1979 },
        { name: 'Regina King', profession: 'Actress', year: 1971 },
        { name: 'Aristotle Onassis', profession: 'Shipping Magnate', year: 1906 }
    ],
    '2-14': [
        { name: 'Frederick Douglass', profession: 'Abolitionist', year: 1818 },
        { name: 'Rob Thomas', profession: 'Singer (Matchbox Twenty)', year: 1972 },
        { name: 'Simon Pegg', profession: 'Actor/Comedian', year: 1970 },
        { name: 'Michael Bloomberg', profession: 'Businessman/Politician', year: 1942 }
    ],
    '3-14': [
        { name: 'Albert Einstein', profession: 'Physicist', year: 1879 },
        { name: 'Billy Crystal', profession: 'Actor/Comedian', year: 1948 },
        { name: 'Stephen Curry', profession: 'NBA Player', year: 1988 },
        { name: 'Michael Caine', profession: 'Actor', year: 1933 }
    ],
    '4-15': [
        { name: 'Leonardo da Vinci', profession: 'Artist/Inventor', year: 1452 },
        { name: 'Emma Watson', profession: 'Actress', year: 1990 },
        { name: 'Seth Rogen', profession: 'Actor/Comedian', year: 1982 },
        { name: 'Claudia Cardinale', profession: 'Actress', year: 1938 }
    ],
    '5-4': [
        { name: 'Audrey Hepburn', profession: 'Actress', year: 1929 },
        { name: 'Will Arnett', profession: 'Actor/Comedian', year: 1970 },
        { name: 'Lance Bass', profession: 'Singer (NSYNC)', year: 1979 },
        { name: 'Hosni Mubarak', profession: 'Egyptian President', year: 1928 }
    ],
    '6-14': [
        { name: 'Donald Trump', profession: '45th US President', year: 1946 },
        { name: 'Che Guevara', profession: 'Revolutionary', year: 1928 },
        { name: 'Boy George', profession: 'Singer', year: 1961 },
        { name: 'Lucy Hale', profession: 'Actress', year: 1989 }
    ],
    '7-4': [
        { name: 'Calvin Coolidge', profession: '30th US President', year: 1872 },
        { name: 'George Steinbrenner', profession: 'Yankees Owner', year: 1930 },
        { name: 'Neil Simon', profession: 'Playwright', year: 1927 },
        { name: 'Gina Lollobrigida', profession: 'Actress', year: 1927 }
    ],
    '8-29': [
        { name: 'Michael Jackson', profession: 'King of Pop', year: 1958 },
        { name: 'Ingrid Bergman', profession: 'Actress', year: 1915 },
        { name: 'Lea Michele', profession: 'Actress/Singer', year: 1986 },
        { name: 'Richard Attenborough', profession: 'Actor/Director', year: 1923 }
    ],
    '9-11': [
        { name: 'Brian De Palma', profession: 'Director', year: 1940 },
        { name: 'Moby', profession: 'Musician', year: 1965 },
        { name: 'Taraji P. Henson', profession: 'Actress', year: 1970 },
        { name: 'D.H. Lawrence', profession: 'Author', year: 1885 }
    ],
    '10-16': [
        { name: 'Oscar Wilde', profession: 'Writer', year: 1854 },
        { name: 'Tim Robbins', profession: 'Actor', year: 1958 },
        { name: 'John Mayer', profession: 'Singer/Guitarist', year: 1977 },
        { name: 'Angela Lansbury', profession: 'Actress', year: 1925 }
    ],
    '11-11': [
        { name: 'Leonardo DiCaprio', profession: 'Actor', year: 1974 },
        { name: 'Demi Moore', profession: 'Actress', year: 1962 },
        { name: 'Calista Flockhart', profession: 'Actress', year: 1964 },
        { name: 'Kurt Vonnegut', profession: 'Author', year: 1922 }
    ],
    '12-25': [
        { name: 'Isaac Newton', profession: 'Physicist/Mathematician', year: 1642 },
        { name: 'Humphrey Bogart', profession: 'Actor', year: 1899 },
        { name: 'Cab Calloway', profession: 'Jazz Singer', year: 1907 },
        { name: 'Annie Lennox', profession: 'Singer', year: 1954 }
    ]
};

// Additional dates data (sample - expand as needed)
const additionalDates = [
    { date: '1-20', events: [
        { year: 2009, event: 'Barack Obama inaugurated as 44th President' },
        { year: 1961, event: 'John F. Kennedy inaugurated as 35th President' }
    ], celebrities: [
        { name: 'Buzz Aldrin', profession: 'Astronaut', year: 1930 },
        { name: 'David Lynch', profession: 'Director', year: 1946 }
    ]},
    { date: '2-27', events: [
        { year: 1933, event: 'Reichstag fire in Germany' },
        { year: 2010, event: '8.8 magnitude earthquake strikes Chile' }
    ], celebrities: [
        { name: 'Elizabeth Taylor', profession: 'Actress', year: 1932 },
        { name: 'Kate Mara', profession: 'Actress', year: 1983 }
    ]},
    { date: '3-26', events: [
        { year: 1979, event: 'Egypt-Israel peace treaty signed' },
        { year: 1997, event: '39 members of Heaven\'s Gate cult commit mass suicide' }
    ], celebrities: [
        { name: 'Keira Knightley', profession: 'Actress', year: 1985 },
        { name: 'Diana Ross', profession: 'Singer', year: 1944 }
    ]},
    { date: '5-25', events: [
        { year: 1977, event: 'Star Wars premieres' },
        { year: 1935, event: 'Jesse Owens breaks 3 world records in 45 minutes' }
    ], celebrities: [
        { name: 'Ian McKellen', profession: 'Actor', year: 1939 },
        { name: 'Mike Myers', profession: 'Actor/Comedian', year: 1963 }
    ]},
    { date: '6-28', events: [
        { year: 1914, event: 'Archduke Franz Ferdinand assassinated, starting WWI' },
        { year: 1969, event: 'Stonewall riots begin in New York' }
    ], celebrities: [
        { name: 'Elon Musk', profession: 'Entrepreneur', year: 1971 },
        { name: 'Mel Brooks', profession: 'Director/Comedian', year: 1926 }
    ]},
    { date: '7-16', events: [
        { year: 1945, event: 'First nuclear weapon test (Trinity)' },
        { year: 1969, event: 'Apollo 11 launches to moon' }
    ], celebrities: [
        { name: 'Will Ferrell', profession: 'Actor/Comedian', year: 1967 },
        { name: 'Ginger Rogers', profession: 'Actress', year: 1911 }
    ]},
    { date: '8-6', events: [
        { year: 1945, event: 'Atomic bomb dropped on Hiroshima' },
        { year: 1991, event: 'Tim Berners-Lee announces World Wide Web' }
    ], celebrities: [
        { name: 'Andy Warhol', profession: 'Artist', year: 1928 },
        { name: 'M. Night Shyamalan', profession: 'Director', year: 1970 }
    ]},
    { date: '9-5', events: [
        { year: 1972, event: 'Munich Olympics massacre' },
        { year: 1997, event: 'Mother Teresa dies' }
    ], celebrities: [
        { name: 'Freddie Mercury', profession: 'Singer (Queen)', year: 1946 },
        { name: 'Michael Keaton', profession: 'Actor', year: 1951 }
    ]},
    { date: '10-3', events: [
        { year: 1990, event: 'Germany reunifies' },
        { year: 1995, event: 'O.J. Simpson found not guilty' }
    ], celebrities: [
        { name: 'Gwen Stefani', profession: 'Singer', year: 1969 },
        { name: 'Clive Owen', profession: 'Actor', year: 1964 }
    ]},
    { date: '11-9', events: [
        { year: 1989, event: 'Berlin Wall falls' },
        { year: 1938, event: 'Kristallnacht ("Night of Broken Glass")' }
    ], celebrities: [
        { name: 'Carl Sagan', profession: 'Astronomer', year: 1934 },
        { name: 'Hedy Lamarr', profession: 'Actress/Inventor', year: 1914 }
    ]},
    { date: '12-7', events: [
        { year: 1941, event: 'Pearl Harbor attacked' },
        { year: 1972, event: 'Apollo 17 launches (last manned moon mission)' }
    ], celebrities: [
        { name: 'Tom Waits', profession: 'Musician', year: 1949 },
        { name: 'Larry Bird', profession: 'NBA Legend', year: 1956 }
    ]}
];

// Merge additional dates into main databases
additionalDates.forEach(item => {
    if (!HISTORICAL_EVENTS[item.date]) {
        HISTORICAL_EVENTS[item.date] = item.events;
    }
    if (!FAMOUS_BIRTHDAYS[item.date]) {
        FAMOUS_BIRTHDAYS[item.date] = item.celebrities;
    }
});

// Global variables
let birthDate = null;
let updateInterval = null;

// Form submission handler
document.getElementById('birthdayForm').addEventListener('submit', function(e) {
    e.preventDefault();

    const year = parseInt(document.getElementById('birthYear').value);
    const month = parseInt(document.getElementById('birthMonth').value);
    const day = parseInt(document.getElementById('birthDay').value);
    const time = document.getElementById('birthTime').value;

    // Validate date
    if (!year || month === '' || !day) {
        alert('Please fill in all required fields');
        return;
    }

    // Create birth date
    if (time) {
        const [hours, minutes] = time.split(':');
        birthDate = new Date(year, month, day, parseInt(hours), parseInt(minutes));
    } else {
        birthDate = new Date(year, month, day);
    }

    // Validate birth date is not in the future
    if (birthDate > new Date()) {
        alert('Birth date cannot be in the future');
        return;
    }

    // Show loading overlay
    document.getElementById('loadingOverlay').style.display = 'flex';

    // Simulate loading delay for better UX
    setTimeout(() => {
        // Hide input section
        document.getElementById('inputSection').style.display = 'none';

        // Show results section
        document.getElementById('resultsSection').style.display = 'block';

        // Show action buttons
        document.getElementById('actionButtons').style.display = 'flex';

        // Hide loading overlay
        document.getElementById('loadingOverlay').style.display = 'none';

        // Calculate and display stats
        calculateAge();
        displayZodiacSign();
        displayGeneration();
        displayFunFacts();
        displayFamousBirthdays();
        displayHistoricalEvents();
        displayNextBirthday();

        // Start real-time updates
        updateInterval = setInterval(calculateAge, 100);

        // Scroll to results
        document.getElementById('resultsSection').scrollIntoView({ behavior: 'smooth' });
    }, 1000);
});

// Calculate age and update display
function calculateAge() {
    if (!birthDate) return;

    const now = new Date();
    const diff = now - birthDate;

    // Calculate total time units
    const totalMilliseconds = diff;
    const totalSeconds = Math.floor(diff / 1000);
    const totalMinutes = Math.floor(totalSeconds / 60);
    const totalHours = Math.floor(totalMinutes / 60);
    const totalDays = Math.floor(totalHours / 24);

    // Calculate age breakdown
    let years = now.getFullYear() - birthDate.getFullYear();
    let months = now.getMonth() - birthDate.getMonth();
    let days = now.getDate() - birthDate.getDate();
    let hours = now.getHours() - birthDate.getHours();
    let minutes = now.getMinutes() - birthDate.getMinutes();
    let seconds = now.getSeconds() - birthDate.getSeconds();
    let milliseconds = now.getMilliseconds() - birthDate.getMilliseconds();

    // Adjust for negative values
    if (milliseconds < 0) {
        seconds--;
        milliseconds += 1000;
    }
    if (seconds < 0) {
        minutes--;
        seconds += 60;
    }
    if (minutes < 0) {
        hours--;
        minutes += 60;
    }
    if (hours < 0) {
        days--;
        hours += 24;
    }
    if (days < 0) {
        months--;
        const lastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
        days += lastMonth.getDate();
    }
    if (months < 0) {
        years--;
        months += 12;
    }

    // Update main age display
    document.getElementById('mainAge').textContent = years;

    // Update breakdown
    document.getElementById('years').textContent = years;
    document.getElementById('months').textContent = months;
    document.getElementById('days').textContent = days;
    document.getElementById('hours').textContent = hours;
    document.getElementById('minutes').textContent = minutes;
    document.getElementById('seconds').textContent = seconds;
    document.getElementById('milliseconds').textContent = milliseconds;

    // Update total statistics
    document.getElementById('totalDays').textContent = totalDays.toLocaleString();
    document.getElementById('totalHours').textContent = totalHours.toLocaleString();
    document.getElementById('totalMinutes').textContent = totalMinutes.toLocaleString();
    document.getElementById('totalSeconds').textContent = totalSeconds.toLocaleString();

    // Calculate heartbeats (average 70 bpm)
    const heartbeats = Math.floor(totalMinutes * 70);
    document.getElementById('heartbeats').textContent = heartbeats.toLocaleString();

    // Calculate breaths (average 15 per minute)
    const breaths = Math.floor(totalMinutes * 15);
    document.getElementById('breaths').textContent = breaths.toLocaleString();
}

// Display zodiac sign
function displayZodiacSign() {
    const month = birthDate.getMonth();
    const day = birthDate.getDate();

    const zodiacSigns = [
        { name: 'Capricorn', emoji: '♑', dates: 'Dec 22 - Jan 19', start: [11, 22], end: [0, 19] },
        { name: 'Aquarius', emoji: '♒', dates: 'Jan 20 - Feb 18', start: [0, 20], end: [1, 18] },
        { name: 'Pisces', emoji: '♓', dates: 'Feb 19 - Mar 20', start: [1, 19], end: [2, 20] },
        { name: 'Aries', emoji: '♈', dates: 'Mar 21 - Apr 19', start: [2, 21], end: [3, 19] },
        { name: 'Taurus', emoji: '♉', dates: 'Apr 20 - May 20', start: [3, 20], end: [4, 20] },
        { name: 'Gemini', emoji: '♊', dates: 'May 21 - Jun 20', start: [4, 21], end: [5, 20] },
        { name: 'Cancer', emoji: '♋', dates: 'Jun 21 - Jul 22', start: [5, 21], end: [6, 22] },
        { name: 'Leo', emoji: '♌', dates: 'Jul 23 - Aug 22', start: [6, 23], end: [7, 22] },
        { name: 'Virgo', emoji: '♍', dates: 'Aug 23 - Sep 22', start: [7, 23], end: [8, 22] },
        { name: 'Libra', emoji: '♎', dates: 'Sep 23 - Oct 22', start: [8, 23], end: [9, 22] },
        { name: 'Scorpio', emoji: '♏', dates: 'Oct 23 - Nov 21', start: [9, 23], end: [10, 21] },
        { name: 'Sagittarius', emoji: '♐', dates: 'Nov 22 - Dec 21', start: [10, 22], end: [11, 21] }
    ];

    let zodiac = zodiacSigns[0]; // Default to Capricorn

    for (const sign of zodiacSigns) {
        const [startMonth, startDay] = sign.start;
        const [endMonth, endDay] = sign.end;

        if (month === startMonth && day >= startDay) {
            zodiac = sign;
            break;
        } else if (month === endMonth && day <= endDay) {
            zodiac = sign;
            break;
        }
    }

    document.getElementById('zodiacEmoji').textContent = zodiac.emoji;
    document.getElementById('zodiacSign').textContent = zodiac.name;
    document.getElementById('zodiacDates').textContent = zodiac.dates;
}

// Display generation
function displayGeneration() {
    const year = birthDate.getFullYear();
    let generation = '';
    let years = '';

    if (year >= 1928 && year <= 1945) {
        generation = 'Silent Generation';
        years = '1928-1945';
    } else if (year >= 1946 && year <= 1964) {
        generation = 'Baby Boomer';
        years = '1946-1964';
    } else if (year >= 1965 && year <= 1980) {
        generation = 'Generation X';
        years = '1965-1980';
    } else if (year >= 1981 && year <= 1996) {
        generation = 'Millennial';
        years = '1981-1996';
    } else if (year >= 1997 && year <= 2012) {
        generation = 'Generation Z';
        years = '1997-2012';
    } else if (year >= 2013) {
        generation = 'Generation Alpha';
        years = '2013-present';
    } else {
        generation = 'Greatest Generation';
        years = 'Before 1928';
    }

    document.getElementById('generation').textContent = generation;
    document.getElementById('generationYears').textContent = years;
}

// Display fun facts
function displayFunFacts() {
    const now = new Date();
    const diff = now - birthDate;
    const totalDays = Math.floor(diff / (1000 * 60 * 60 * 24));
    const totalHours = Math.floor(diff / (1000 * 60 * 60));

    const facts = [
        `You've lived approximately ${Math.floor(totalHours / 24 * 8).toLocaleString()} hours sleeping (assuming 8 hours per night)`,
        `You've experienced ${Math.floor(totalDays / 365.25 * 365.25).toLocaleString()} sunrises and sunsets`,
        `Your heart has beaten approximately ${Math.floor(totalDays * 24 * 60 * 70).toLocaleString()} times`,
        `You've taken approximately ${Math.floor(totalDays * 20000).toLocaleString()} steps in your lifetime`,
        `You've consumed approximately ${Math.floor(totalDays * 2000).toLocaleString()} calories`,
        `You've drunk approximately ${Math.floor(totalDays * 2).toLocaleString()} liters of water`
    ];

    const factsHTML = facts.map(fact => `<p class="p-3 bg-white/20 rounded-lg"><i class="fas fa-lightbulb mr-2"></i> ${fact}</p>`).join('');
    document.getElementById('funFacts').innerHTML = factsHTML;
}

// Display famous birthdays with REAL DATA
function displayFamousBirthdays() {
    const month = birthDate.getMonth() + 1;
    const day = birthDate.getDate();
    const key = `${month}-${day}`;

    const celebrities = FAMOUS_BIRTHDAYS[key];

    if (celebrities && celebrities.length > 0) {
        const html = celebrities.map(celeb =>
            `<div class="p-3 bg-white/10 rounded-lg">
                <p class="text-white font-bold"><i class="fas fa-star mr-2 text-yellow-400"></i> ${celeb.name}</p>
                <p class="text-white/70 text-sm">${celeb.profession} (${celeb.year})</p>
            </div>`
        ).join('');
        document.getElementById('famousBirthdays').innerHTML = html;
    } else {
        document.getElementById('famousBirthdays').innerHTML = `
            <div class="col-span-2 p-4 bg-white/10 rounded-lg text-center">
                <p class="text-white/80"><i class="fas fa-info-circle mr-2"></i> Share your birthday with many notable people throughout history!</p>
            </div>
        `;
    }
}

// Display historical events with REAL DATA
function displayHistoricalEvents() {
    const month = birthDate.getMonth() + 1;
    const day = birthDate.getDate();
    const key = `${month}-${day}`;

    const events = HISTORICAL_EVENTS[key];

    if (events && events.length > 0) {
        const html = events.map(event =>
            `<div class="p-3 bg-white/5 rounded-lg">
                <p class="text-white/90 font-semibold">${event.year}</p>
                <p class="text-white/70 text-sm"><i class="fas fa-scroll mr-2"></i> ${event.event}</p>
            </div>`
        ).join('');
        document.getElementById('historicalEvents').innerHTML = html;
    } else {
        document.getElementById('historicalEvents').innerHTML = `
            <div class="col-span-2 p-4 bg-white/5 rounded-lg text-center">
                <p class="text-white/80"><i class="fas fa-info-circle mr-2"></i> Many significant events have occurred on this day throughout history.</p>
            </div>
        `;
    }
}

// Display next birthday countdown
function displayNextBirthday() {
    const now = new Date();
    const currentYear = now.getFullYear();
    let nextBirthday = new Date(currentYear, birthDate.getMonth(), birthDate.getDate());

    // If birthday has passed this year, calculate for next year
    if (nextBirthday < now) {
        nextBirthday = new Date(currentYear + 1, birthDate.getMonth(), birthDate.getDate());
    }

    const diff = nextBirthday - now;
    const daysUntil = Math.ceil(diff / (1000 * 60 * 60 * 24));

    document.getElementById('nextBirthdayDays').textContent = daysUntil;
    document.getElementById('nextBirthdayDate').textContent = nextBirthday.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

// Reset button handler
document.getElementById('resetBtn').addEventListener('click', function() {
    // Clear interval
    if (updateInterval) {
        clearInterval(updateInterval);
        updateInterval = null;
    }

    // Reset birth date
    birthDate = null;

    // Hide results section
    document.getElementById('resultsSection').style.display = 'none';

    // Hide action buttons
    document.getElementById('actionButtons').style.display = 'none';

    // Show input section
    document.getElementById('inputSection').style.display = 'block';

    // Reset form
    document.getElementById('birthdayForm').reset();

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Share button handler - Shows custom share modal
document.getElementById('shareBtn').addEventListener('click', function() {
    document.getElementById('shareModal').classList.remove('hidden');
});

// Close share modal
function closeShareModal() {
    document.getElementById('shareModal').classList.add('hidden');
}

// Share functions
function shareViaText() {
    const age = document.getElementById('mainAge').textContent;
    const totalDays = document.getElementById('totalDays').textContent;
    const text = `🎂 I'm ${age} years old!\n\n📊 Lifetime Stats:\n• ${totalDays} days lived\n• ${document.getElementById('heartbeats').textContent} heartbeats\n• ${document.getElementById('breaths').textContent} breaths\n\nCalculate yours at: ${window.location.href}`;

    // Copy to clipboard
    navigator.clipboard.writeText(text).then(() => {
        showShareFeedback('Text copied to clipboard! ✅');
        setTimeout(closeShareModal, 1500);
    }).catch(err => {
        // Fallback - create textarea
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        showShareFeedback('Text copied to clipboard! ✅');
        setTimeout(closeShareModal, 1500);
    });
}

function shareViaWhatsApp() {
    const age = document.getElementById('mainAge').textContent;
    const text = `🎂 I'm ${age} years old! Check out your lifetime stats at: ${window.location.href}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    closeShareModal();
}

function shareViaTwitter() {
    const age = document.getElementById('mainAge').textContent;
    const text = `🎂 I'm ${age} years old! Calculate your lifetime stats`;
    const url = window.location.href;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
    closeShareModal();
}

function shareViaFacebook() {
    const url = window.location.href;
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank');
    closeShareModal();
}

function shareViaEmail() {
    const age = document.getElementById('mainAge').textContent;
    const subject = 'Check out my Lifetime Stats!';
    const body = `I just discovered I'm ${age} years old and calculated my lifetime statistics!\n\nCheck it out: ${window.location.href}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    closeShareModal();
}

function shareViaSMS() {
    const age = document.getElementById('mainAge').textContent;
    const text = `I'm ${age} years old! Calculate your lifetime stats: ${window.location.href}`;
    // iOS and Android support different schemes
    const smsLink = /iPhone|iPad|iPod/i.test(navigator.userAgent)
        ? `sms:&body=${encodeURIComponent(text)}`
        : `sms:?body=${encodeURIComponent(text)}`;
    window.location.href = smsLink;
    closeShareModal();
}

function copyLink() {
    const url = window.location.href;
    navigator.clipboard.writeText(url).then(() => {
        showShareFeedback('Link copied to clipboard! ✅');
        setTimeout(closeShareModal, 1500);
    }).catch(err => {
        showShareFeedback('Failed to copy link');
    });
}

function showShareFeedback(message) {
    const feedback = document.getElementById('shareFeedback');
    feedback.textContent = message;
    feedback.classList.remove('hidden');
    setTimeout(() => {
        feedback.classList.add('hidden');
    }, 3000);
}

// Set max year to current year
document.getElementById('birthYear').max = new Date().getFullYear();
