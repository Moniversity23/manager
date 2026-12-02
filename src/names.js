// src/names.js — player name pools, one per football nation. Every player is fictional: a name
// is one first name and one surname drawn from his nation's pool, so a Nigerian side reads
// differently from a German or Japanese one. Pools are large (40+ first names, 50+ surnames per
// nation) so squads rarely repeat a name.

const POOLS = {
  England: {
    first: ['Alfie', 'Archie', 'Ashton', 'Bailey', 'Barnaby', 'Callum', 'Charlie', 'Conor', 'Declan', 'Dominic', 'Eddie', 'Elliot', 'Ellis', 'Finley', 'Freddie', 'Gareth', 'George', 'Harvey', 'Harry', 'Hayden', 'Jadon', 'Jamal', 'Jenson', 'Jude', 'Kieran', 'Kyle', 'Lewis', 'Luca', 'Marcus', 'Mason', 'Morgan', 'Nathan', 'Ollie', 'Oscar', 'Reece', 'Rhys', 'Rio', 'Rowan', 'Ruben', 'Spencer', 'Tobias', 'Trent', 'Tyrone', 'Wesley', 'Zak'],
    last: ['Ainsworth', 'Appleby', 'Ashcroft', 'Barlow', 'Beckett', 'Blackwood', 'Bradshaw', 'Brennan', 'Calloway', 'Cartwright', 'Chadwick', 'Colby', 'Crane', 'Dalton', 'Dempsey', 'Eastwood', 'Fairclough', 'Fenwick', 'Garside', 'Greaves', 'Hadley', 'Halliwell', 'Hargreaves', 'Holloway', 'Ibbotson', 'Kendrick', 'Langford', 'Lockwood', 'Marlow', 'Mercer', 'Nettleton', 'Oakley', 'Okafor-Reid', 'Pemberton', 'Prescott', 'Quigley', 'Radcliffe', 'Rainford', 'Redfern', 'Sandford', 'Sharpe', 'Stanton', 'Thackeray', 'Thornley', 'Underhill', 'Varley', 'Wainwright', 'Westbrook', 'Whitlock', 'Winstanley', 'Yardley', 'Adeyinka', 'Bassey-Cole', 'Mbeki-Hall'],
  },
  Spain: {
    first: ['Adrián', 'Aitor', 'Alejo', 'Álvaro', 'Ander', 'Beñat', 'Borja', 'Bruno', 'César', 'Dani', 'Darío', 'Eder', 'Enzo', 'Ferran', 'Gael', 'Gonzalo', 'Hugo', 'Ibai', 'Iker', 'Ismael', 'Joan', 'Joel', 'Jorge', 'Julen', 'Leandro', 'Manu', 'Marc', 'Mikel', 'Nacho', 'Néstor', 'Oier', 'Oriol', 'Pau', 'Pelayo', 'Quique', 'Raúl', 'Rubén', 'Samu', 'Saúl', 'Sergi', 'Unai', 'Víctor', 'Xabi', 'Yeray', 'Zigor'],
    last: ['Abascal', 'Aguirre', 'Alcázar', 'Arriaga', 'Balaguer', 'Barrios', 'Beltrán', 'Cabrera', 'Calderón', 'Carrasco', 'Cifuentes', 'Cortés', 'Delgado', 'Echeverría', 'Escobar', 'Espinosa', 'Fuentes', 'Gallardo', 'Guerrero', 'Ibáñez', 'Ibarrola', 'Larrañaga', 'Lozano', 'Manzano', 'Madrazo', 'Mendizábal', 'Montoya', 'Navarro', 'Olmedo', 'Ortega', 'Palacios', 'Peñalver', 'Quintana', 'Rivas', 'Robledo', 'Salcedo', 'Santamaría', 'Segura', 'Soler', 'Tejada', 'Urrutia', 'Valverde', 'Velasco', 'Villanueva', 'Yáñez', 'Zabaleta', 'Zamora', 'Bengoetxea', 'Casals', 'Puigdoménech', 'Roselló', 'Vidal-Serra'],
  },
  Germany: {
    first: ['Anton', 'Arne', 'Bastian', 'Benno', 'Cedric', 'Dennis', 'Emil', 'Erik', 'Fabian', 'Felix', 'Florian', 'Finn', 'Gregor', 'Hannes', 'Henrik', 'Jannik', 'Jonas', 'Julian', 'Kai', 'Karim', 'Konrad', 'Lennart', 'Leon', 'Linus', 'Malik', 'Marvin', 'Mats', 'Maximilian', 'Moritz', 'Niklas', 'Nils', 'Ole', 'Pascal', 'Philipp', 'Robin', 'Ruben', 'Serge', 'Silas', 'Tim', 'Till', 'Timo', 'Valentin', 'Yannick', 'Jascha', 'Deniz'],
    last: ['Ackermann', 'Albrecht', 'Bachmann', 'Baumgartner', 'Brandstetter', 'Brückner', 'Dietrich', 'Dorn', 'Eberhardt', 'Engel', 'Falk', 'Feldmann', 'Gebhardt', 'Grünewald', 'Hartmann', 'Heidenreich', 'Hoffmeister', 'Jäger', 'Kessler', 'Kirchner', 'Klostermann', 'Krämer', 'Lindner', 'Lorenz', 'Mertens', 'Nordhoff', 'Overbeck', 'Pfeiffer', 'Rademacher', 'Reinhardt', 'Rosenthal', 'Sattler', 'Schreiber', 'Schwarzkopf', 'Seidel', 'Steinbach', 'Thalmann', 'Ullrich', 'Vogelsang', 'Wagenknecht', 'Weidner', 'Winkler', 'Zeller', 'Ziegler', 'Aydemir', 'Öztürk', 'Kowalczyk', 'Mbemba-Krause', 'Adeyemi-Lang', 'Çelik'],
  },
  Brazil: {
    first: ['Adriano', 'Alisson', 'Anderson', 'Bernardo', 'Breno', 'Caio', 'Cauã', 'Davi', 'Denílson', 'Douglas', 'Éder', 'Edson', 'Everton', 'Fabrício', 'Gabriel', 'Geovane', 'Gustavo', 'Heitor', 'Igor', 'Jefferson', 'João Pedro', 'Juninho', 'Kauê', 'Léo', 'Lucas', 'Luan', 'Marcelo', 'Matheus', 'Murilo', 'Neto', 'Otávio', 'Pedro', 'Rafinha', 'Raí', 'Renan', 'Ronaldo', 'Samuel', 'Thiago', 'Vinícius', 'Vitor', 'Wallace', 'Wendell', 'Yago', 'Yuri', 'Zé Carlos'],
    last: ['Abreu', 'Albuquerque', 'Amaral', 'Aragão', 'Barbosa', 'Bittencourt', 'Brandão', 'Cardoso', 'Carvalho', 'Cavalcanti', 'Coutinho', 'Damasceno', 'Dantas', 'Espíndola', 'Falcão', 'Figueiredo', 'Fonseca', 'Guimarães', 'Lacerda', 'Leite', 'Macedo', 'Maranhão', 'Medeiros', 'Mendonça', 'Monteiro', 'Nascimento', 'Nogueira', 'Pacheco', 'Paiva', 'Peixoto', 'Queiroz', 'Rangel', 'Rebouças', 'Rezende', 'Sampaio', 'Sardinha', 'Siqueira', 'Tavares', 'Teixeira', 'Toledo', 'Valadares', 'Vasconcelos', 'Viana', 'Ximenes', 'Zanetti', 'do Vale', 'da Mata', 'dos Anjos', 'de Paula', 'Bragança'],
  },
  Argentina: {
    first: ['Agustín', 'Alan', 'Alexis', 'Bautista', 'Benjamín', 'Braian', 'Cristian', 'Dylan', 'Emiliano', 'Enzo', 'Exequiel', 'Facundo', 'Franco', 'Gastón', 'Germán', 'Gonzalo', 'Ignacio', 'Joaquín', 'Juan Cruz', 'Julián', 'Lautaro', 'Leandro', 'Lisandro', 'Luciano', 'Maxi', 'Matías', 'Mauro', 'Nahuel', 'Nicolás', 'Octavio', 'Pablo', 'Ramiro', 'Rodrigo', 'Santiago', 'Sebastián', 'Thiago', 'Tobías', 'Tomás', 'Valentín', 'Walter', 'Lucas', 'Ezequiel', 'Iván', 'Marcos'],
    last: ['Achával', 'Aguilera', 'Albornoz', 'Arce', 'Balbuena', 'Barrenechea', 'Benedetto', 'Bustos', 'Cabral', 'Cardozo', 'Castañeda', 'Coronel', 'Durañona', 'Echeverri', 'Fariña', 'Figueroa', 'Galván', 'Godoy', 'Ibarra', 'Insaurralde', 'Lezcano', 'Ludueña', 'Maidana', 'Mansilla', 'Mendiondo', 'Monzón', 'Nardelli', 'Ojeda', 'Pedernera', 'Pereyra', 'Quiroga', 'Rattalino', 'Rojas', 'Romagnoli', 'Saravia', 'Scarpetta', 'Sarmiento', 'Tagliaferro', 'Toledo', 'Ugarte', 'Vallejos', 'Vera', 'Villalba', 'Zalazar', 'Zubeldía', 'Bianchi', 'Colombo', 'Ferraro', 'Giuliani', 'Lombardi'],
  },
  USA: {
    first: ['Aidan', 'Anthony', 'Austin', 'Brandon', 'Brenden', 'Caden', 'Cameron', 'Chase', 'Cole', 'DeAndre', 'Diego', 'Dylan', 'Ethan', 'Gianluca', 'Griffin', 'Hunter', 'Jalen', 'Jesús', 'Jordan', 'Josh', 'Kelvin', 'Kevin', 'Landon', 'Logan', 'Malik', 'Mateo', 'Miles', 'Paxton', 'Quinn', 'Ricardo', 'Riley', 'Sergio', 'Tanner', 'Taylor', 'Trey', 'Tyler', 'Walker', 'Weston', 'Xavier', 'Zack', 'Darnell', 'Emmanuel', 'Kwadwo', 'Santiago'],
    last: ['Alvarado', 'Banks', 'Beaumont', 'Bridges', 'Calhoun', 'Castellano', 'Dawkins', 'Delgado', 'Easton', 'Fairbanks', 'Garrison', 'Hawthorne', 'Holloway', 'Jefferson', 'Kowalski', 'Landry', 'Mackenzie', 'Maddox', 'Navarrete', 'Oduro', 'Okonjo', 'Pruitt', 'Ramsey', 'Redmond', 'Sandoval', 'Sterling', 'Thibodeaux', 'Underwood', 'Valdivia', 'Whitaker', 'Yoon', 'Zeigler', 'Abernathy', 'Boateng-Price', 'Carmichael', 'Donnelly', 'Esposito', 'Fitzgerald', 'Gallagher', 'Huang', 'Ibekwe', 'Jankowski', 'Kessler', 'Lindqvist', 'Montgomery', 'Nakashima', 'Ostrowski', 'Petrosyan', 'Rosales', 'Stratton'],
  },
  Nigeria: {
    first: ['Abiodun', 'Adebayo', 'Akin', 'Bamidele', 'Chidera', 'Chidi', 'Chigozie', 'Chinedu', 'Chukwuma', 'Damilola', 'Ebuka', 'Efe', 'Ejike', 'Emeka', 'Femi', 'Gbenga', 'Ifeanyi', 'Ikenna', 'Jide', 'Kelechi', 'Kunle', 'Lekan', 'Nnamdi', 'Obinna', 'Odion', 'Olamide', 'Olumide', 'Onyeka', 'Osaze', 'Segun', 'Somto', 'Taiwo', 'Tobi', 'Tochukwu', 'Uzoma', 'Ugochukwu', 'Umar', 'Victor', 'Wale', 'Yakubu', 'Zubair', 'Ahmed', 'Sadiq', 'Kayode', 'Babatunde'],
    last: ['Abubakar', 'Adeleke', 'Adesanya', 'Agbaje', 'Ajayi', 'Akande', 'Akpan', 'Aluko', 'Amadi', 'Anyanwu', 'Babangida', 'Balogun', 'Chukwudi', 'Danjuma', 'Ebong', 'Egbuna', 'Ekpo', 'Ezenwa', 'Falade', 'Gambo', 'Ibekwe', 'Idowu', 'Igwe', 'Ihejirika', 'Ikemefuna', 'Kanayo', 'Lawal', 'Madu', 'Nwachukwu', 'Nwankwo', 'Nwosu', 'Obi', 'Odukoya', 'Ogbonna', 'Ogunleye', 'Okafor', 'Okeke', 'Olaniyan', 'Oloyede', 'Onuoha', 'Onwuzurike', 'Oyelaran', 'Salami', 'Sanusi', 'Tijani', 'Uchenna', 'Udoh', 'Umeh', 'Usman', 'Yusuf', 'Nwaogu', 'Chigoziri'],
  },
  Ghana: {
    first: ['Abdul', 'Abeiku', 'Afriyie', 'Agyeman', 'Akwasi', 'Baba', 'Bernard', 'Derrick', 'Ebo', 'Edmund', 'Emmanuel', 'Fiifi', 'Gideon', 'Ibrahim', 'Isaac', 'Jojo', 'Jordan', 'Kobina', 'Kojo', 'Kwabena', 'Kwadwo', 'Kwaku', 'Kwesi', 'Kweku', 'Majeed', 'Mohammed', 'Nana', 'Nii', 'Osei', 'Papa', 'Prince', 'Richmond', 'Salis', 'Samuel', 'Selorm', 'Sulley', 'Thomas', 'Yaw', 'Yoofi', 'Kofi', 'Kwame', 'Ekow', 'Fuseini', 'Elvis'],
    last: ['Abankwah', 'Acheampong', 'Adomako', 'Adjei', 'Afful', 'Agyapong', 'Agyei', 'Akoto', 'Amankwah', 'Amponsah', 'Ampofo', 'Annan', 'Ansah', 'Antwi', 'Aboagye', 'Asiedu', 'Asante', 'Ayensu', 'Baffour', 'Boadu', 'Bonsu', 'Darko', 'Danso', 'Dwamena', 'Eshun', 'Fosu-Mensah', 'Gyamfi', 'Gyimah', 'Kyei', 'Lartey', 'Nkansah', 'Nketia', 'Nyarko', 'Ofori', 'Oppong', 'Otoo', 'Owusu-Ansah', 'Paintsil', 'Quartey', 'Sarpong', 'Sowah', 'Tandoh', 'Tetteh', 'Wiredu', 'Yamoah', 'Yiadom', 'Zakaria', 'Abdulai', 'Iddrisu', 'Tawiah'],
  },
  Japan: {
    first: ['Akira', 'Ao', 'Daichi', 'Daiki', 'Eiji', 'Gaku', 'Genki', 'Hayato', 'Hideki', 'Hiroki', 'Itsuki', 'Junya', 'Kaito', 'Kaoru', 'Keito', 'Kento', 'Koki', 'Kota', 'Kyosuke', 'Makoto', 'Masaya', 'Minato', 'Naoki', 'Reo', 'Riku', 'Ritsu', 'Ryo', 'Ryota', 'Shogo', 'Shuto', 'Sota', 'Taiga', 'Takeru', 'Takehiro', 'Takuma', 'Tatsuya', 'Wataru', 'Yuito', 'Yuma', 'Yuta', 'Yuto', 'Zento', 'Haruto', 'Ren'],
    last: ['Aoyama', 'Arakawa', 'Enomoto', 'Fujimoto', 'Fukuda', 'Hamada', 'Hasegawa', 'Hayashi', 'Hirano', 'Ikeda', 'Imai', 'Inoue', 'Ishikawa', 'Iwata', 'Kaneshiro', 'Kawasaki', 'Kikuchi', 'Kimura', 'Kondo', 'Kuwabara', 'Maeda', 'Matsumoto', 'Minagawa', 'Miyamoto', 'Morita', 'Murakami', 'Nagai', 'Nishimura', 'Noguchi', 'Ogawa', 'Okada', 'Onishi', 'Sakurai', 'Sakamoto', 'Shibata', 'Shimizu', 'Sugiyama', 'Tanimoto', 'Tsukamoto', 'Uchida', 'Ueda', 'Wakabayashi', 'Watanabe', 'Yamada', 'Yamaguchi', 'Yoshida', 'Hoshino', 'Kurosawa', 'Tachibana', 'Furukawa'],
  },
  Australia: {
    first: ['Aiden', 'Angus', 'Archer', 'Bailey', 'Blake', 'Brodie', 'Cooper', 'Callan', 'Darcy', 'Declan', 'Flynn', 'Fraser', 'Harrison', 'Hamish', 'Jackson', 'Jai', 'Jordy', 'Kai', 'Koby', 'Lachlan', 'Liam', 'Marco', 'Mitch', 'Nash', 'Nikita', 'Oli', 'Patrick', 'Riley', 'Rory', 'Sam', 'Tate', 'Thomas', 'Trent', 'Xavier', 'Zac', 'Dimitri', 'Stefan', 'Tomi', 'Kosta', 'Luka', 'Jaxon', 'Lucas', 'Deng', 'Yianni'],
    last: ['Anastasiou', 'Atkinson', 'Ballantyne', 'Brannigan', 'Caruso', 'Cavallaro', 'Corrigan', 'Dalgleish', 'Delaney', 'Everingham', 'Farrugia', 'Galloway', 'Giannopoulos', 'Halloran', 'Hartigan', 'Jovanovic', 'Kavanagh', 'Kingsford', 'Lamberti', 'Lindeman', 'Macarthur', 'McTavish', 'Milanovic', 'Mulvaney', 'Nolan', 'Novak', 'Rourke', 'Papadopoulos', 'Paterson', 'Pellegrino', 'Rafferty', 'Ryder', 'Stojanovski', 'Talbot', 'Tavita', 'Toure', 'Vella', 'Warburton', 'Wentworth', 'Whitlam', 'Yilmaz', 'Zammit', 'Zoricich', 'Abernethy', 'Blackall', 'Coolibah', 'Dunstan', 'Fitzroy', 'Marangoni', 'Deng-Harris'],
  },
};

// Nations without a league of their own, whose players come through foreign academies
// (src/engine/academyEngine.js). Common names of each country, combined at random; the first
// names of famous players from these countries are left out, so well-known pairs are unlikely.
Object.assign(POOLS, {
  Senegal: {
    first: ['Abdoulaye', 'Alioune', 'Amadou', 'Assane', 'Babacar', 'Bamba', 'Boubacar', 'Cheikh', 'Demba', 'Djibril', 'El Hadji', 'Fallou', 'Habib', 'Ibrahima', 'Khadim', 'Lamine', 'Malick', 'Mamadou', 'Mbaye', 'Modou', 'Moussa', 'Ndiaga', 'Ousmane', 'Saliou', 'Serigne', 'Souleymane', 'Tidiane', 'Youssou', 'Aliou', 'Mansour'],
    last: ['Ba', 'Badji', 'Camara', 'Ciss', 'Coly', 'Dabo', 'Dème', 'Diagne', 'Diallo', 'Diatta', 'Diédhiou', 'Dieng', 'Diop', 'Diouf', 'Fall', 'Faye', 'Gassama', 'Gaye', 'Guèye', 'Kane', 'Kouyaté', 'Lô', 'Mbengue', 'Mbodj', 'Ndao', 'Ndiaye', 'Ndour', 'Niang', 'Niasse', 'Sall', 'Samb', 'Sarr', 'Seck', 'Sène', 'Sow', 'Sy', 'Thiam', 'Touré', 'Wade', 'Tine'],
  },
  'Ivory Coast': {
    first: ['Adama', 'Arsène', 'Brice', 'Cédric', 'Christian', 'Emmanuel', 'Fabrice', 'Franck', 'Hervé', 'Ibrahim', 'Jean-Marc', 'Junior', 'Koffi', 'Kouadio', 'Mamadou', 'Moïse', 'Ousmane', 'Patrick', 'Souleymane', 'Yannick', 'Yao', 'Yohan', 'Zié', 'Abou', 'Bakary', 'Daouda', 'Inza', 'Jonathan', 'Romaric', 'Serge'],
    last: ['Aké', 'Ahoua', 'Bamba', 'Coulibaly', 'Diabaté', 'Doumbia', 'Fofana', 'Gnagnon', 'Koné', 'Konan', 'Kouakou', 'Kouamé', 'Kouassi', "N'Guessan", 'Ouattara', 'Sangaré', 'Soro', 'Tanoh', 'Touré', 'Traoré', 'Yao', 'Zahui', 'Zoro', 'Adjé', 'Bédi', 'Dagnogo', 'Gohi', 'Kipré', 'Lago', 'Méité', 'Oulaï', 'Yobouet', 'Zézé', 'Assalé', 'Brou', 'Dje', 'Ehui', 'Gnahoré', 'Kacou', 'Yapi'],
  },
  Cameroon: {
    first: ['Alain', 'André', 'Arnaud', 'Benjamin', 'Brice', 'Christian', 'Clinton', 'Collins', 'Didier', 'Éric', 'Fabrice', 'Franck', 'Georges', 'Guy', 'Henri', 'Jacques', 'Jean-Pierre', 'Joël', 'Joseph', 'Landry', 'Marcel', 'Nicolas', 'Olivier', 'Patrice', 'Pierre', 'Raoul', 'Stéphane', 'Vincent', 'Yannick', 'Gaël'],
    last: ['Abanda', 'Ambassa', 'Atangana', 'Bebey', 'Belinga', 'Biloa', 'Ebanda', 'Ekwalla', 'Elong', 'Essama', 'Essomba', 'Eyong', 'Fouda', 'Kana', 'Kotto', 'Mballa', 'Mbarga', 'Mbock', 'Messina', 'Ndzana', 'Ngono', 'Njoya', 'Nkodo', 'Nlend', 'Olinga', 'Omgba', 'Ondoua', 'Owona', 'Tchakounté', 'Tchoupo', 'Wandji', 'Yebga', 'Zambo', 'Ze', 'Zoa', 'Abessolo', 'Ateba', 'Bilong', 'Etoundi', 'Manga'],
  },
  Morocco: {
    first: ['Adil', 'Amine', 'Anas', 'Ayoub', 'Bilal', 'Hamza', 'Hicham', 'Ilias', 'Imran', 'Ismail', 'Jawad', 'Khalid', 'Mehdi', 'Mohamed', 'Mounir', 'Nabil', 'Nordin', 'Omar', 'Othmane', 'Rachid', 'Reda', 'Saad', 'Selim', 'Soufiane', 'Tarik', 'Walid', 'Yassine', 'Youssef', 'Zakaria', 'Driss'],
    last: ['Abdelhak', 'Alaoui', 'Bakkali', 'Belhaj', 'Benali', 'Benjelloun', 'Bennani', 'Berrada', 'Bouazza', 'Chakir', 'Chraibi', 'El Amrani', 'El Fassi', 'El Idrissi', 'El Khalfi', 'El Mansouri', 'Ennaji', 'Fikri', 'Hajji', 'Haddad', 'Idrissi', 'Jabri', 'Kabbaj', 'Kettani', 'Lahlou', 'Lamrani', 'Mansouri', 'Naciri', 'Ouazzani', 'Rahmouni', 'Saidi', 'Sebti', 'Tazi', 'Zaki', 'Ziani', 'Zouhri', 'Bennis', 'Filali', 'Guessous', 'Sqalli'],
  },
  Uruguay: {
    first: ['Agustín', 'Bruno', 'Camilo', 'Diego', 'Facundo', 'Federico', 'Felipe', 'Gastón', 'Gonzalo', 'Guillermo', 'Ignacio', 'Joaquín', 'Jonathan', 'Juan Pablo', 'Leandro', 'Lucas', 'Maximiliano', 'Nicolás', 'Rodrigo', 'Santiago', 'Thiago', 'Valentín', 'Washington', 'Matías', 'Emiliano', 'Franco', 'Martín', 'Mauricio', 'Germán', 'Sebastián'],
    last: ['Acosta', 'Antúnez', 'Barreiro', 'Bermúdez', 'Brum', 'Cabrera', 'Castelli', 'Correa', 'Curbelo', 'Echenique', 'Fajardo', 'Ferreira', 'Fonseca', 'Gaggero', 'Garcés', 'Godoy', 'Lemos', 'Lorenzo', 'Machado', 'Meneses', 'Olivera', 'Olmos', 'Pereyra', 'Piriz', 'Quiroga', 'Rocha', 'Saravia', 'Sosa', 'Techera', 'Umpiérrez', 'Varela', 'Viera', 'Zubía', 'Arocena', 'Borges', 'Cardozo', 'Dutra', 'Etcheverry', 'Larrañaga', 'Spinelli'],
  },
  Colombia: {
    first: ['Alejandro', 'Andrés', 'Brayan', 'Camilo', 'Carlos', 'Cristian', 'Daniel', 'David', 'Duván', 'Edwin', 'Esteban', 'Fabián', 'Felipe', 'Harold', 'Hernán', 'Iván', 'Jaider', 'Jeison', 'Jhon', 'Johan', 'Jorge', 'Julián', 'Kevin', 'Mateo', 'Óscar', 'Sebastián', 'Stiven', 'Wilmar', 'Yerson', 'Juan Camilo'],
    last: ['Arango', 'Ballesteros', 'Bedoya', 'Betancur', 'Cardona', 'Castaño', 'Correa', 'Cortés', 'Echeverri', 'Gaviria', 'Giraldo', 'Guzmán', 'Hurtado', 'Londoño', 'Loaiza', 'Mejía', 'Montoya', 'Mosquera', 'Muñoz', 'Palacio', 'Patiño', 'Restrepo', 'Rentería', 'Rivas', 'Salazar', 'Tabares', 'Uribe', 'Valencia', 'Vargas', 'Velásquez', 'Zuluaga', 'Agudelo', 'Benítez', 'Carmona', 'Gallego', 'Ocampo', 'Pineda', 'Quiceno', 'Rendón', 'Serna'],
  },
  Mexico: {
    first: ['Alan', 'Alejandro', 'Alexis', 'Andrés', 'Ángel', 'Brian', 'César', 'Diego', 'Eduardo', 'Emilio', 'Erick', 'Fernando', 'Gerardo', 'Héctor', 'Iván', 'Jesús', 'Jorge', 'José Juan', 'Julián', 'Luis Ángel', 'Marco', 'Miguel', 'Omar', 'Raúl', 'Rodolfo', 'Santiago', 'Sebastián', 'Uriel', 'Víctor', 'Rogelio'],
    last: ['Aguilar', 'Alvarado', 'Arellano', 'Ayala', 'Barragán', 'Cervantes', 'Chávez', 'Contreras', 'Cortés', 'Delgado', 'Escamilla', 'Espinoza', 'Fierro', 'Galindo', 'Gallardo', 'Garza', 'Guerrero', 'Ibarra', 'Medina', 'Montes', 'Navarro', 'Orozco', 'Padilla', 'Peralta', 'Quiñones', 'Ramírez', 'Rangel', 'Reyes', 'Salcedo', 'Sandoval', 'Solís', 'Tapia', 'Treviño', 'Valdez', 'Vega', 'Villalobos', 'Zamora', 'Zúñiga', 'Esquivel', 'Lozada'],
  },
  Portugal: {
    first: ['Afonso', 'André', 'António', 'Bruno', 'Diogo', 'Duarte', 'Fábio', 'Filipe', 'Francisco', 'Gonçalo', 'Guilherme', 'Henrique', 'Hugo', 'João Pedro', 'Jorge', 'Leonardo', 'Lourenço', 'Luís', 'Martim', 'Miguel', 'Nuno', 'Paulo', 'Pedro', 'Rafael', 'Ricardo', 'Rodrigo', 'Rúben', 'Salvador', 'Simão', 'Tiago', 'Tomás', 'Vasco', 'Vitor'],
    last: ['Almeida', 'Amaral', 'Antunes', 'Azevedo', 'Baptista', 'Barros', 'Borges', 'Brito', 'Cabral', 'Calado', 'Carneiro', 'Coelho', 'Cordeiro', 'Correia', 'Esteves', 'Faria', 'Figueiredo', 'Fontes', 'Freitas', 'Gaspar', 'Gouveia', 'Leal', 'Lobo', 'Loureiro', 'Magalhães', 'Matos', 'Medeiros', 'Moura', 'Nogueira', 'Pacheco', 'Pinheiro', 'Pires', 'Queirós', 'Rebelo', 'Sampaio', 'Seixas', 'Simões', 'Tavares', 'Teixeira', 'Valente'],
  },
  France: {
    first: ['Adrien', 'Alexandre', 'Arthur', 'Aurélien', 'Baptiste', 'Bastien', 'Benjamin', 'Clément', 'Corentin', 'Damien', 'Enzo', 'Florian', 'Gaëtan', 'Hugo', 'Jordan', 'Julien', 'Lucas', 'Mathis', 'Maxime', 'Nathan', 'Noah', 'Quentin', 'Raphaël', 'Romain', 'Samuel', 'Théo', 'Thomas', 'Valentin', 'Yanis', 'Malik', 'Moussa', 'Ibrahim'],
    last: ['Aubert', 'Barbier', 'Bertrand', 'Blanchard', 'Bonnet', 'Boucher', 'Bourgeois', 'Brun', 'Carpentier', 'Chevalier', 'Colin', 'Collet', 'Dumont', 'Durand', 'Fabre', 'Faure', 'Fleury', 'Fournier', 'Gauthier', 'Gilbert', 'Guérin', 'Lacroix', 'Lambert', 'Laurent', 'Lefebvre', 'Lemaire', 'Leroy', 'Marchand', 'Masson', 'Mercier', 'Meunier', 'Moreau', 'Noël', 'Perrin', 'Renard', 'Roussel', 'Vasseur', 'Camara', 'Diaby', 'Benyahia'],
  },
  Italy: {
    first: ['Alessandro', 'Andrea', 'Antonio', 'Christian', 'Daniele', 'Davide', 'Edoardo', 'Emanuele', 'Fabio', 'Federico', 'Filippo', 'Francesco', 'Gabriele', 'Giacomo', 'Gianluca', 'Giorgio', 'Giovanni', 'Leonardo', 'Lorenzo', 'Luca', 'Manuel', 'Marco', 'Matteo', 'Mattia', 'Nicolò', 'Pietro', 'Riccardo', 'Simone', 'Stefano', 'Tommaso'],
    last: ['Amato', 'Barbieri', 'Bellini', 'Benedetti', 'Bernardi', 'Cattaneo', 'Colombo', 'Costa', "D'Angelo", 'De Luca', 'Esposito', 'Fabbri', 'Ferrara', 'Fontana', 'Gallo', 'Gentile', 'Greco', 'Leone', 'Lombardi', 'Longo', 'Marchetti', 'Mariani', 'Martini', 'Monti', 'Moretti', 'Negri', 'Orlando', 'Palumbo', 'Parisi', 'Rinaldi', 'Rizzo', 'Sala', 'Santoro', 'Serra', 'Testa', 'Valentini', 'Vitale', 'Caruso', 'Ferri', 'Guidi'],
  },
  Netherlands: {
    first: ['Bart', 'Bas', 'Daan', 'Dirk', 'Finn', 'Floris', 'Gijs', 'Jasper', 'Jelle', 'Joep', 'Joost', 'Lars', 'Luuk', 'Maarten', 'Mats', 'Milan', 'Niels', 'Noah', 'Pim', 'Rick', 'Roel', 'Ruben', 'Sem', 'Stijn', 'Thijs', 'Tim', 'Youri', 'Jesper', 'Teun', 'Wessel'],
    last: ['Bakker', 'Bosman', 'Brouwer', 'De Bruin', 'De Graaf', 'De Haan', 'De Wit', 'Dekker', 'Dijkstra', 'Hendriks', 'Hoekstra', 'Jansen', 'Kok', 'Koster', 'Kuiper', 'Meijer', 'Mulder', 'Peters', 'Postma', 'Prins', 'Schouten', 'Van Beek', 'Van den Berg', 'Van Dam', 'Van der Meer', 'Van Leeuwen', 'Verhoeven', 'Visser', 'Vos', 'Willems', 'Zwart', 'Brands', 'Hofman', 'Timmer', 'Kramer', 'Nijland', 'Smeets', 'Van Rijn', 'Wolters', 'Bosch'],
  },
  Norway: {
    first: ['Anders', 'Andreas', 'Aksel', 'Bendik', 'Birk', 'Eirik', 'Eskil', 'Even', 'Fredrik', 'Henrik', 'Håkon', 'Isak', 'Jakob', 'Jonas', 'Kristian', 'Lars', 'Magnus', 'Markus', 'Mathias', 'Morten', 'Ola', 'Ole', 'Sander', 'Sindre', 'Sondre', 'Stian', 'Sverre', 'Tobias', 'Vegard', 'Vetle'],
    last: ['Aasen', 'Andersen', 'Bakke', 'Berg', 'Brekke', 'Dahl', 'Eide', 'Ellingsen', 'Fjeld', 'Haugen', 'Hagen', 'Halvorsen', 'Hansen', 'Hovland', 'Jacobsen', 'Johansen', 'Karlsen', 'Kristiansen', 'Larsen', 'Lie', 'Lund', 'Moe', 'Myhre', 'Nilsen', 'Nygård', 'Olsen', 'Pedersen', 'Rønning', 'Sandvik', 'Solberg', 'Strand', 'Sæther', 'Tveit', 'Vik', 'Aune', 'Sunde', 'Bjørnstad', 'Grønvold', 'Lien', 'Opsahl'],
  },
  Denmark: {
    first: ['Andreas', 'Anders', 'Asger', 'Bertram', 'Casper', 'Christoffer', 'Emil', 'Frederik', 'Gustav', 'Jannik', 'Jesper', 'Jonas', 'Kasper', 'Lasse', 'Magnus', 'Malthe', 'Mikkel', 'Mads', 'Nikolaj', 'Oliver', 'Rasmus', 'Simon', 'Søren', 'Thomas', 'Tobias', 'Victor', 'William', 'Jeppe', 'Morten', 'Noah'],
    last: ['Andersen', 'Bach', 'Bang', 'Bertelsen', 'Dahl', 'Frandsen', 'Friis', 'Hansen', 'Holm', 'Hougaard', 'Jakobsen', 'Juul', 'Kristensen', 'Larsen', 'Laursen', 'Lund', 'Madsen', 'Møller', 'Mortensen', 'Nielsen', 'Nørgaard', 'Olesen', 'Poulsen', 'Rasmussen', 'Schmidt', 'Sørensen', 'Thomsen', 'Pedersen', 'Lauridsen', 'Kofoed', 'Krogh', 'Bjerre', 'Dalsgaard', 'Holst', 'Iversen', 'Mikkelsen', 'Overgaard', 'Søgaard', 'Toft', 'Vinther'],
  },
  Sweden: {
    first: ['Albin', 'Alexander', 'Anton', 'Axel', 'Carl', 'David', 'Elias', 'Emil', 'Erik', 'Filip', 'Hampus', 'Joel', 'Johan', 'Jonathan', 'Kalle', 'Linus', 'Ludvig', 'Melker', 'Nils', 'Oscar', 'Pontus', 'Rasmus', 'Samuel', 'Simon', 'Viktor', 'Wilhelm', 'Edvin', 'Isac', 'Leo', 'Theo'],
    last: ['Andersson', 'Berglund', 'Bergström', 'Björk', 'Dahlberg', 'Ekström', 'Eriksson', 'Gustafsson', 'Hedlund', 'Holmberg', 'Hägglund', 'Isaksson', 'Jakobsson', 'Johansson', 'Lindberg', 'Lindgren', 'Lindqvist', 'Lundgren', 'Magnusson', 'Nilsson', 'Nordin', 'Nyström', 'Olsson', 'Persson', 'Sandberg', 'Sjöberg', 'Ström', 'Sundberg', 'Svensson', 'Wallin', 'Wikström', 'Åberg', 'Öberg', 'Blomqvist', 'Engström', 'Falk', 'Hellström', 'Lindholm', 'Norberg', 'Sundqvist'],
  },
  'South Korea': {
    first: ['Byung-ho', 'Chang-min', 'Dae-sung', 'Dong-hyun', 'Hyun-woo', 'Ji-hoon', 'Jin-woo', 'Jun-ho', 'Jung-min', 'Kyung-won', 'Min-jun', 'Min-ho', 'Sang-woo', 'Seung-ho', 'Seung-woo', 'Si-woo', 'Sung-min', 'Tae-yang', 'Woo-jin', 'Ye-jun', 'Yong-jae', 'Yu-jin', 'Do-yun', 'Ha-jun', 'Hyun-jun', 'Jae-won', 'Ji-ho', 'Joon-young', 'Seo-jun', 'Tae-hoon'],
    last: ['Ahn', 'Bae', 'Baek', 'Cha', 'Chae', 'Cho', 'Choi', 'Chung', 'Gong', 'Ha', 'Han', 'Heo', 'Hong', 'Hwang', 'Im', 'Jang', 'Jeon', 'Jeong', 'Jin', 'Joo', 'Kang', 'Kim', 'Ko', 'Kwon', 'Lee', 'Lim', 'Moon', 'Na', 'Nam', 'Noh', 'Oh', 'Park', 'Ryu', 'Seo', 'Shin', 'Song', 'Um', 'Woo', 'Yang', 'Yoon'],
  },
});

// Used for a nation that has no pool of its own.
const FALLBACK = {
  first: [...POOLS.England.first.slice(0, 12), ...POOLS.Spain.first.slice(0, 12), ...POOLS.Nigeria.first.slice(0, 12), ...POOLS.Japan.first.slice(0, 12)],
  last: [...POOLS.England.last.slice(0, 14), ...POOLS.Spain.last.slice(0, 14), ...POOLS.Nigeria.last.slice(0, 14), ...POOLS.Japan.last.slice(0, 14)],
};

const poolFor = nation => POOLS[nation] || FALLBACK;

// A name that depends only on the nation and a number (no RNG): used to rename existing saves.
function nameFromHash(nation, h) {
  const pool = poolFor(nation);
  return `${pool.first[h % pool.first.length]} ${pool.last[(h >>> 9) % pool.last.length]}`;
}

module.exports = { POOLS, poolFor, nameFromHash };
