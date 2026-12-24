/* Atlas Muscular — data. Adding an exercise = adding an entry to `exercises`. UI text is in Spanish. */
(function (root) {
  'use strict';

  /* Anatomy shared by every exercise. */
  const muscles = {
    latU: { name: 'Dorsal ancho · fibras torácicas', short: 'Dorsal (alto)', latin: 'Latissimus dorsi', origin: 'Apófisis espinosas T7–T12', insertion: 'Surco intertubercular del húmero', labelSide: -1 },
    latM: { name: 'Dorsal ancho · fibras lumbares', short: 'Dorsal (medio)', latin: 'Latissimus dorsi', origin: 'Fascia toracolumbar (L1–L5)', insertion: 'Surco intertubercular del húmero', labelSide: -1 },
    latL: { name: 'Dorsal ancho · fibras ilíacas', short: 'Dorsal (bajo)', latin: 'Latissimus dorsi', origin: 'Cresta ilíaca posterior y costillas 9–12', insertion: 'Surco intertubercular del húmero', labelSide: -1 },
    teres: { name: 'Redondo mayor', short: 'Redondo mayor', latin: 'Teres major', origin: 'Ángulo inferior de la escápula', insertion: 'Labio medial del surco intertubercular', labelSide: -1 },
    trapL: { name: 'Trapecio inferior', short: 'Trapecio inf.', latin: 'Trapezius, pars ascendens', origin: 'Apófisis espinosas T4–T12', insertion: 'Espina de la escápula (extremo medial)', labelSide: 1 },
    trapM: { name: 'Trapecio medio', short: 'Trapecio medio', latin: 'Trapezius, pars transversa', origin: 'Apófisis espinosas C7–T3', insertion: 'Acromion y espina de la escápula', labelSide: 1 },
    trapU: { name: 'Trapecio superior', short: 'Trapecio sup.', latin: 'Trapezius, pars descendens', origin: 'Occipital y ligamento nucal', insertion: 'Tercio lateral de la clavícula', labelSide: 1 },
    rhomb: { name: 'Romboides', short: 'Romboides', latin: 'Rhomboideus major et minor', origin: 'Apófisis espinosas C7–T5', insertion: 'Borde medial de la escápula', labelSide: 1, deep: true },
    infra: { name: 'Infraespinoso', short: 'Infraespinoso', latin: 'Infraspinatus', origin: 'Fosa infraespinosa de la escápula', insertion: 'Tubérculo mayor del húmero', labelSide: 1 },
    deltP: { name: 'Deltoides posterior', short: 'Deltoides post.', latin: 'Deltoideus, pars spinalis', origin: 'Espina de la escápula', insertion: 'Tuberosidad deltoidea del húmero', labelSide: 1 },
    deltM: { name: 'Deltoides medio', short: 'Deltoides medio', latin: 'Deltoideus, pars acromialis', origin: 'Acromion', insertion: 'Tuberosidad deltoidea del húmero', labelSide: 1 },
    deltA: { name: 'Deltoides anterior', short: 'Deltoides ant.', latin: 'Deltoideus, pars clavicularis', origin: 'Tercio lateral de la clavícula', insertion: 'Tuberosidad deltoidea del húmero', labelSide: -1 },
    biceps: { name: 'Bíceps braquial', short: 'Bíceps', latin: 'Biceps brachii', origin: 'Tubérculo supraglenoideo y apófisis coracoides', insertion: 'Tuberosidad del radio', labelSide: 1 },
    brach: { name: 'Braquial', short: 'Braquial', latin: 'Brachialis', origin: 'Mitad distal de la cara anterior del húmero', insertion: 'Tuberosidad y apófisis coronoides del cúbito', labelSide: -1 },
    brad: { name: 'Braquiorradial', short: 'Braquiorradial', latin: 'Brachioradialis', origin: 'Cresta supracondílea lateral del húmero', insertion: 'Apófisis estiloides del radio', labelSide: 1 },
    triceps: { name: 'Tríceps · cabeza larga', short: 'Tríceps (c. larga)', latin: 'Triceps brachii, caput longum', origin: 'Tubérculo infraglenoideo de la escápula', insertion: 'Olécranon', labelSide: -1 },
    triLong: { name: 'Tríceps · cabeza larga', short: 'Tríceps (c. larga)', latin: 'Triceps brachii, caput longum', origin: 'Tubérculo infraglenoideo de la escápula', insertion: 'Olécranon', labelSide: -1 },
    triLat: { name: 'Tríceps · cabeza lateral', short: 'Tríceps (c. lateral)', latin: 'Triceps brachii, caput laterale', origin: 'Cara posterior del húmero, por encima del surco del nervio radial', insertion: 'Olécranon', labelSide: 1 },
    triMed: { name: 'Tríceps · cabeza medial', short: 'Tríceps (c. medial)', latin: 'Triceps brachii, caput mediale', origin: 'Cara posterior del húmero, por debajo del surco del nervio radial', insertion: 'Olécranon', labelSide: -1 },
    forearm: { name: 'Flexores del antebrazo', short: 'Flexores antebrazo', latin: 'Mm. flexores antebrachii', origin: 'Epicóndilo medial del húmero, cúbito y radio', insertion: 'Carpo, metacarpo y falanges', labelSide: -1 },
    pec: { name: 'Pectoral mayor · porción esternocostal', short: 'Pectoral mayor', latin: 'Pectoralis major, pars sternocostalis', origin: 'Esternón y cartílagos costales 1–6', insertion: 'Labio lateral del surco intertubercular', labelSide: 1 },
    erector: { name: 'Erectores espinales', short: 'Erectores', latin: 'Erector spinae', origin: 'Sacro, cresta ilíaca y apófisis espinosas lumbares', insertion: 'Costillas y vértebras torácicas', labelSide: 1 },
    rectFem: { name: 'Recto femoral', short: 'Recto femoral', latin: 'Rectus femoris', origin: 'Espina ilíaca anteroinferior', insertion: 'Tuberosidad de la tibia (por el tendón rotuliano)', labelSide: 1 },
    vastLat: { name: 'Vasto lateral', short: 'Vasto lateral', latin: 'Vastus lateralis', origin: 'Trocánter mayor y línea áspera del fémur', insertion: 'Tuberosidad de la tibia (por el tendón rotuliano)', labelSide: 1 },
    vastMed: { name: 'Vasto medial', short: 'Vasto medial', latin: 'Vastus medialis', origin: 'Línea intertrocantérea y línea áspera del fémur', insertion: 'Tuberosidad de la tibia (por el tendón rotuliano)', labelSide: -1 },
    gluteMax: { name: 'Glúteo mayor', short: 'Glúteo mayor', latin: 'Gluteus maximus', origin: 'Cresta ilíaca posterior, sacro y cóccix', insertion: 'Tuberosidad glútea del fémur y cintilla iliotibial', labelSide: 1 },
    adductor: { name: 'Aductores (aductor mayor)', short: 'Aductores', latin: 'Adductor magnus et longus', origin: 'Rama del pubis e isquion', insertion: 'Línea áspera y tubérculo aductor del fémur', labelSide: -1 },
    hamstr: { name: 'Isquiotibiales', short: 'Isquiotibiales', latin: 'Biceps femoris, semitendinosus, semimembranosus', origin: 'Tuberosidad isquiática', insertion: 'Cabeza del peroné y cara medial de la tibia', labelSide: 1 },
    bicFem: { name: 'Bíceps femoral', short: 'Bíceps femoral', latin: 'Biceps femoris', origin: 'Tuberosidad isquiática (cabeza larga) y línea áspera del fémur (cabeza corta)', insertion: 'Cabeza del peroné', labelSide: 1 },
    semiten: { name: 'Semitendinoso', short: 'Semitendinoso', latin: 'Semitendinosus', origin: 'Tuberosidad isquiática', insertion: 'Cara medial de la tibia (pata de ganso)', labelSide: -1 },
    semimem: { name: 'Semimembranoso', short: 'Semimembranoso', latin: 'Semimembranosus', origin: 'Tuberosidad isquiática', insertion: 'Cóndilo medial de la tibia', labelSide: -1 },
    gasMed: { name: 'Gemelo medial', short: 'Gemelo medial', latin: 'Gastrocnemius, caput mediale', origin: 'Cóndilo medial del fémur', insertion: 'Calcáneo (tendón de Aquiles)', labelSide: -1 },
    gasLat: { name: 'Gemelo lateral', short: 'Gemelo lateral', latin: 'Gastrocnemius, caput laterale', origin: 'Cóndilo lateral del fémur', insertion: 'Calcáneo (tendón de Aquiles)', labelSide: 1 },
    tibAnt: { name: 'Tibial anterior', short: 'Tibial anterior', latin: 'Tibialis anterior', origin: 'Cóndilo lateral y cara lateral de la tibia', insertion: 'Cuneiforme medial y base del primer metatarsiano', labelSide: 1 },
    extDig: { name: 'Extensor largo de los dedos', short: 'Extensor de los dedos', latin: 'Extensor digitorum longus', origin: 'Cóndilo lateral de la tibia y peroné', insertion: 'Falanges media y distal de los dedos 2 a 5', labelSide: -1 },
    gastroc: { name: 'Gemelos', short: 'Gemelos', latin: 'Gastrocnemius', origin: 'Cóndilos del fémur', insertion: 'Calcáneo (tendón de Aquiles)', labelSide: 1 },
    soleus: { name: 'Sóleo', short: 'Sóleo', latin: 'Soleus', origin: 'Cara posterior de la tibia y el peroné', insertion: 'Calcáneo (tendón de Aquiles)', labelSide: -1 },
    abs: { name: 'Recto abdominal', short: 'Recto abdominal', latin: 'Rectus abdominis', origin: 'Pubis', insertion: 'Cartílagos costales 5–7 y apófisis xifoides', labelSide: -1 }
  };

  const tiers = {
    3: { label: 'Motor principal', hint: 'Hace el movimiento' },
    2: { label: 'Sinergista', hint: 'Ayuda al motor principal' },
    1: { label: 'Apoyo y estabilización', hint: 'Sostiene la postura o aporta poco' },
    0: { label: 'Casi no participa', hint: '' }
  };

  const sources = {
    contreras2015: {
      short: 'Contreras et al. 2015',
      cite: 'Contreras B., Vigotsky A.D., Schoenfeld B.J., Beardsley C., Cronin J. (2015). A comparison of gluteus maximus, biceps femoris, and vastus lateralis electromyographic activity in the back squat and barbell hip thrust exercises. J Appl Biomech 31(6):452–458.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/26214739/',
      what: '13 mujeres entrenadas, 10RM: EMG de glúteo, bíceps femoral y vasto lateral en hip thrust y sentadilla.'
    },
    neto2019: {
      short: 'Neto et al. 2019',
      cite: 'Neto W.K., Vieira T.L., Gama E.F. (2019). Barbell hip thrust, muscular activation and performance: a systematic review. J Sports Sci Med 18(2):198–206.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/31191088/',
      what: 'Revisión sistemática de 12 artículos sobre activación y rendimiento con hip thrust.'
    },
    mccurdy2021: {
      short: 'McCurdy et al. 2021',
      cite: 'McCurdy K., Walker J., Kelly C., Polinski M. (2021). Hip and knee extensor activation during the hip thrust and rear-foot-elevated split squat in trained females. J Strength Cond Res 35(5):1201–1207.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/33900255/',
      what: '20 mujeres entrenadas, 80% 1RM: EMG de glúteo, cuádriceps e isquiotibiales por tramos del recorrido.'
    },
    brazil2021: {
      short: 'Brazil et al. 2021',
      cite: 'Brazil A., Needham L., Palmer J.L., Bezodis I.N. (2021). A comprehensive biomechanical analysis of the barbell hip thrust. PLoS ONE 16(3):e0249307.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/33780488/',
      what: '19 hombres entrenados, 70% 1RM: momentos de fuerza en cadera, rodilla, tobillo y tronco.'
    },
    otsuka2021: {
      short: 'Otsuka et al. 2021',
      cite: 'Otsuka M., Honjo T., Nagano A., Isaka T. (2021). Kinetics in lumbosacral and lower-limb joints of sprinters during barbell hip thrust compared to deadlift and back squat. PLoS ONE 16(7):e0251418.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/34197487/',
      what: '11 velocistas, 6RM: momentos de fuerza en zona lumbar, cadera y rodilla en hip thrust, peso muerto y sentadilla.'
    },
    kassiano2024: {
      short: 'Kassiano et al. 2024',
      cite: 'Kassiano W. et al. (2024). Addition of the barbell hip thrust elicits greater increases in gluteus maximus muscle thickness in untrained young women. Int J Strength Cond 4(1).',
      url: 'https://doi.org/10.47206/ijsc.v4i1.284',
      what: '33 mujeres sin experiencia, 10 semanas: prensa y peso muerto con piernas rígidas, con o sin hip thrust añadido.'
    },
    maeo2023: {
      short: 'Maeo et al. 2023',
      cite: 'Maeo S. et al. (2023). Triceps brachii hypertrophy is substantially greater after elbow extension training performed in the overhead versus neutral arm position. Eur J Sport Sci 23(7):1240–1250.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/35819335/',
      what: '21 adultos, 12 semanas en polea, 5×10 al 70% 1RM: un brazo por encima de la cabeza y el otro junto al cuerpo. Resonancia.'
    },
    kholinne2018: {
      short: 'Kholinne et al. 2018',
      cite: 'Kholinne E. et al. (2018). The different role of each head of the triceps brachii muscle in elbow extension. Acta Orthop Traumatol Turc 52(3):201–205.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/29503079/',
      what: '10 personas: EMG y modelo de fuerza de cada cabeza con el hombro a 0, 45, 90, 135 y 180°.'
    },
    davidson2010: {
      short: 'Davidson y Rice 2010',
      cite: 'Davidson A.W., Rice C.L. (2010). Effect of shoulder angle on the activation pattern of the elbow extensors during a submaximal isometric fatiguing contraction. Muscle Nerve 42(4):514–521.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/20740626/',
      what: '10 hombres jóvenes, EMG con electrodos finos, contracción sostenida con el hombro a 0 y a 90°.'
    },
    rendos2016: {
      short: 'Rendos et al. 2016',
      cite: 'Rendos N.K. et al. (2016). Differences in muscle activity during cable resistance training are influenced by variations in handle types. J Strength Cond Res 30(7):2001–2009.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/26694502/',
      what: 'Extensión de tríceps en polea de 90 a 0° con tres agarres: uno normal y dos con bola. EMG.'
    },
    hussain2020: {
      short: 'Hussain et al. 2020',
      cite: 'Hussain J., Sundaraj K., Subramaniam I.D., Lam C.K. (2020). Muscle fatigue in the three heads of triceps brachii during intensity and speed variations of triceps push-down exercise. Front Physiol 11:112.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/32153422/',
      what: '25 personas, extensión en polea al 30, 45 y 60% 1RM y tres velocidades, hasta el fallo. EMG.'
    },
    andersen2014: {
      short: 'Andersen et al. 2014',
      cite: 'Andersen V. et al. (2014). Effects of grip width on muscle strength and activation in the lat pull-down. J Strength Cond Res 28(4):1135–1142.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/24662157/',
      what: '15 hombres, 6RM, agarre prono a 1×, 1,5× y 2× la distancia biacromial.'
    },
    lusk2010: {
      short: 'Lusk et al. 2010',
      cite: 'Lusk S.J., Hale B., Russell D. (2010). Grip width and forearm orientation effects on muscle activity during the lat pull-down. J Strength Cond Res 24(7):1895–1900.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/20543740/',
      what: '12 hombres, 70% de 1RM, diseño 2×2: ancho × orientación del antebrazo.'
    },
    signorile2002: {
      short: 'Signorile et al. 2002',
      cite: 'Signorile J.F., Zink A., Szwed S. (2002). A comparative electromyographical investigation of muscle utilization patterns using various hand positions during the lat pull-down. J Strength Cond Res 16(4):539–546.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/12423182/',
      what: '10 hombres, 10RM, cuatro variantes: cerrado, supino, abierto por delante y abierto tras nuca.'
    },
    paton1995: {
      short: 'Paton y Brown 1995',
      cite: 'Paton M.E., Brown J.M. (1995). Functional differentiation within latissimus dorsi. Electromyogr Clin Neurophysiol 35(5):301–309.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/7498076/',
      what: 'Seis pares de electrodos a lo largo del origen del dorsal, contracciones isométricas.'
    },
    schoenfeld2017: {
      short: 'Schoenfeld et al. 2017',
      cite: 'Schoenfeld B.J., Ogborn D., Krieger J.W. (2017). Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis. J Sports Sci 35(11):1073–1082.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/27433992/',
      what: 'Meta-regresión de 15 estudios y 34 grupos de tratamiento.'
    },
    padovan2026: {
      short: 'Padovan et al. 2026',
      cite: 'Padovan R., Cè E., Longo S., Tornatore G., Trentin C., Esposito F., Coratella G. (2026). High-density surface electromyography excitation of prime movers in the narrow vs. wide grip seated row exercise. J Hum Kinet 104:71–86.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/43081124/',
      what: '14 hombres entrenados, cargas de 8RM, remo sentado con agarre estrecho y ancho, EMG de alta densidad.'
    },
    lehman2004: {
      short: 'Lehman et al. 2004',
      cite: 'Lehman G.J., Buchan D.D., Lundy A., Myers N., Nalborczyk A. (2004). Variations in muscle activation levels during traditional latissimus dorsi weight training exercises. Dyn Med 3(1):4.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/15228624/',
      what: 'Jalón ancho, jalón supino y remo sentado con y sin retracción escapular, en tramos isométricos de 10 s.'
    },
    kubo2019: {
      short: 'Kubo et al. 2019',
      cite: 'Kubo K., Ikebukuro T., Yata H. (2019). Effects of squat training with different depths on lower limb muscle volumes. Eur J Appl Physiol 119(9):1933–1942.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/31230110/',
      what: '17 hombres, 10 semanas de sentadilla completa (140° de rodilla) o media (90°), volumen muscular medido por resonancia.'
    },
    bloomquist2013: {
      short: 'Bloomquist et al. 2013',
      cite: 'Bloomquist K., Langberg H., Karlsen S., Madsgaard S., Boesen M., Raastad T. (2013). Effect of range of motion in heavy load squatting on muscle and tendon adaptations. Eur J Appl Physiol 113(8):2133–2142.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/23604798/',
      what: '17 hombres, 12 semanas de sentadilla de 0 a 120° o de 0 a 60° de flexión de rodilla.'
    },
    krause2025: {
      short: 'Krause Neto et al. 2025',
      cite: 'Krause Neto W., Krause T.L.V., Gama E.F. (2025). The impact of resistance training on gluteus maximus hypertrophy: a systematic review and meta-analysis. Front Physiol 16:1542334.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/40276368/',
      what: 'Revisión de 12 estudios sobre crecimiento del glúteo mayor con ejercicios de extensión de cadera.'
    },
    larsen2025: {
      short: 'Larsen et al. 2025',
      cite: 'Larsen S. et al. (2025). The effects of hip flexion angle on quadriceps femoris muscle hypertrophy in the leg extension exercise. J Sports Sci 43(2):210–221.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/39699974/',
      what: '22 hombres sin experiencia, 10 semanas; una pierna con la cadera a 40° y la otra a 90°. Grosor por ultrasonido.'
    },
    maeo2021: {
      short: 'Maeo et al. 2021',
      cite: 'Maeo S. et al. (2021). Greater hamstrings muscle hypertrophy but similar damage protection after training at long versus short muscle lengths. Med Sci Sports Exerc 53(4):825–837.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/33009197/',
      what: '20 adultos, 12 semanas; una pierna con curl sentado y la otra tumbado. Volumen por resonancia.'
    },
    delgado2019: {
      short: 'Delgado et al. 2019',
      cite: 'Delgado J., Drinkwater E.J., Banyard H.G., Haff G.G., Nosaka K. (2019). Comparison between back squat, Romanian deadlift, and barbell hip thrust for leg and hip muscle activities during hip extension. J Strength Cond Res 33(10):2595–2601.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/31356511/',
      what: '8 hombres con experiencia, a 60 kg y a 1RM. EMG de vasto lateral, bíceps femoral y glúteo mayor.'
    },
    morin2025: {
      short: 'Morin et al. 2025',
      cite: 'Morin T., Doguet V., Nordez A., Caillet A., Lacourpaille L. (2025). Minimal role of hamstring hypertrophy in strength transfer between Nordic hamstring and stiff-leg deadlift: a blinded randomized controlled trial. J Strength Cond Res 39(9):924–932.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/40644669/',
      what: '36 personas sin experiencia, 9 semanas; curl nórdico, peso muerto con piernas rígidas o nada. Volumen por ultrasonido 3D.'
    },
    kinoshita2023: {
      short: 'Kinoshita et al. 2023',
      cite: 'Kinoshita M. et al. (2023). Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training. Front Physiol 14:1272106.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/38156065/',
      what: '14 adultos sin experiencia, 12 semanas; una pierna de pie y la otra sentada. Volumen por resonancia.'
    },
    kassiano2023: {
      short: 'Kassiano et al. 2023',
      cite: 'Kassiano W. et al. (2023). Greater gastrocnemius muscle hypertrophy after partial range of motion training performed at long muscle lengths. J Strength Cond Res 37(9):1746–1753.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/37015016/',
      what: '42 mujeres jóvenes, 8 semanas de elevación de talones en prensa: recorrido completo, mitad baja o mitad alta.'
    },
    psatha2017: {
      short: 'Psatha et al. 2017',
      cite: 'Psatha M. et al. (2017). Age-related changes in the effects of strength training on lower leg muscles in healthy individuals measured using MRI. BMJ Open Sport Exerc Med 3(1):e000249.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/28761720/',
      what: '44 hombres y mujeres sanos de tres grupos de edad, 8 semanas, dos días por semana. Resonancia de la pierna.'
    },
    clark2019: {
      short: 'Clark et al. 2019',
      cite: 'Clark D.R., Lambert M.I., Hunter A.M. (2019). Trunk muscle activation in the back and hack squat at the same relative loads. J Strength Cond Res 33(Suppl 1):S60–S69.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/28704312/',
      what: '10 hombres, sentadilla libre y hack a 65–95% de la carga máxima, EMG del tronco.'
    },
    bazvalle2022: {
      short: 'Baz-Valle et al. 2022',
      cite: 'Baz-Valle E. et al. (2022). A systematic review of the effects of different resistance training volumes on muscle hypertrophy. J Hum Kinet 81:199–210.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/35291645/',
      what: 'Siete ensayos en personas de 18 a 35 años con al menos un año de entrenamiento.'
    },
    pelland2026: {
      short: 'Pelland et al. 2026',
      cite: 'Pelland J.C., Remmert J.F., Robinson Z.P., Hinson S.R., Zourdos M.C. (2026). The resistance training dose response: meta-regressions exploring the effects of weekly volume and frequency on muscle hypertrophy and strength gains. Sports Med 56(2):481–505.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/41343037/',
      what: 'Metarregresión de 67 estudios y 2058 personas.'
    },
    refalo2023: {
      short: 'Refalo et al. 2023',
      cite: 'Refalo M.C., Helms E.R., Trexler E.T., Hamilton D.L., Fyfe J.J. (2023). Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a systematic review with meta-analysis. Sports Med 53(3):649–665.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/36334240/',
      what: 'Metaanálisis de 15 estudios que comparan entrenar hasta el fallo o quedarse antes.'
    },
    robinson2024: {
      short: 'Robinson et al. 2024',
      cite: 'Robinson Z.P. et al. (2024). Exploring the dose-response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy: a series of meta-regressions. Sports Med 54(9):2209–2231.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/38970765/',
      what: 'Metarregresiones exploratorias según las repeticiones que quedaban en reserva, estimadas por los autores.'
    },
    varovic2025: {
      short: 'Varovic et al. 2025',
      cite: 'Varovic D., Wolf M., Schoenfeld B.J., Steele J., Grgic J., Mikulic P. (2025). Does muscle length influence regional hypertrophy? A systematic review and meta-analysis. Int J Sports Med 46(14):1027–1036.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/40570881/',
      what: 'Metaanálisis de 12 estudios en adultos jóvenes: entrenar con el músculo más largo o más corto.'
    },
    difonza2026: {
      short: 'Di Fonza et al. 2026',
      cite: 'Di Fonza D. et al. (2026). Electromyographic analysis of latissimus dorsi activation during common resistance training exercises: a narrative review. J Funct Morphol Kinesiol 11(3):315.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/42647355/',
      what: 'Revisión narrativa de 23 estudios de EMG del dorsal en jalones, remos, dominadas y pullover.'
    },
    valerio2021: {
      short: 'Valério et al. 2021',
      cite: 'Valério D.F. et al. (2021). The effects of lifting straps in maximum strength, number of repetitions and muscle activation during lat pull-down. Sports Biomech 20(7):858–865.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/31198105/',
      what: '12 hombres entrenados, jalón con y sin correas: 1RM y 3 series al fallo con el 70%.'
    },
    padovan2025: {
      short: 'Padovan et al. 2025',
      cite: 'Padovan R., Cè E., Longo S., Tornatore G., Esposito F., Coratella G. (2025). High-density surface electromyography excitation of prime movers across scapular positions in the seated row. J Funct Morphol Kinesiol 11(1):6.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/41562724/',
      what: '14 hombres entrenados, cargas de 8RM, remo sentado con las escápulas fijas o libres.'
    },
    kinoshita2026: {
      short: 'Kinoshita et al. 2026',
      cite: 'Kinoshita M. et al. (2026). Hypertrophic effects of single- versus multi-joint exercise: a direct comparison between knee extension and leg press. Med Sci Sports Exerc 58(7):1566–1580.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/41630124/',
      what: '17 adultos sin experiencia, 12 semanas; una pierna con extensión de rodilla y la otra con prensa. Volumen por resonancia.'
    },
    pedrosa2022: {
      short: 'Pedrosa et al. 2022',
      cite: 'Pedrosa G.F. et al. (2022). Partial range of motion training elicits favorable improvements in muscular adaptations when carried out at long muscle lengths. Eur J Sport Sci 22(8):1250–1260.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/33977835/',
      what: '45 mujeres sin experiencia, extensión de rodilla en recorrido completo (100° a 30°), mitad inicial, mitad final o alterno.'
    },
    pedrosa2025: {
      short: 'Pedrosa et al. 2025',
      cite: 'Pedrosa G.F. et al. (2025). From full to partials: investigating the impact of range of motion training on maximum isometric action, and muscle hypertrophy in young women. J Sports Sci 43(15):1440–1451.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/40366729/',
      what: '50 mujeres sin experiencia, los mismos cuatro recorridos de extensión de rodilla.'
    },
    plotkin2023: {
      short: 'Plotkin et al. 2023',
      cite: 'Plotkin D.L. et al. (2023). Hip thrust and back squat training elicit similar gluteus muscle hypertrophy and transfer similarly to the deadlift. Front Physiol 14:1279170.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/37877099/',
      what: '34 personas sin experiencia, 9 semanas de sentadilla o hip thrust. Sección muscular por resonancia.'
    },
    kawama2024: {
      short: 'Kawama et al. 2024',
      cite: 'Kawama R. et al. (2024). Can eccentric-only resistance training decrease passive muscle stiffness while increasing size and strength of hamstrings? Med Sci Sports Exerc 56(12):2349–2361.',
      url: 'https://pubmed.ncbi.nlm.nih.gov/39010311/',
      what: '36 hombres jóvenes, 10 semanas de peso muerto con piernas rígidas, solo la bajada, dos o tres días por semana, o nada.'
    }
  };

  /* Findings that hold for any exercise. stopAt adds the sign to look for in this one. */
  const volume = {
    title: 'Volumen semanal',
    body: 'Más series por semana dan más crecimiento, pero cada serie extra suma menos que la anterior. Para hombres jóvenes entrenados, una revisión propone de 12 a 20 series semanales por grupo muscular.',
    level: 'solida', src: ['pelland2026', 'schoenfeld2017', 'bazvalle2022']
  };
  const stopAt = (sign) => ({
    title: 'Cuándo parar la serie',
    body: 'Acercarte al fallo ayuda a crecer, pero llegar a él no ha demostrado ser mejor que parar antes. En la práctica, ' + sign,
    level: 'solida', src: ['refalo2023', 'robinson2024']
  });

  const exercises = {
    'jalon-abierto': {
      name: 'Jalón al pecho',
      variant: 'Agarre abierto',
      grip: 'Prono, manos a unas 2× el ancho de hombros',
      actions: [
        ['Hombro', 'Aducción en el plano frontal'],
        ['Escápula', 'Depresión, retracción y rotación inferior'],
        ['Codo', 'Flexión']
      ],
      tempo: { con: 1.5, hold: 0.5, ecc: 2.2, stretch: 0.5, move: 'jalon' },
      tempoWords: ['bajada', 'pausa', 'subida'],
      phases: {
        con: ['Concéntrica', 'la barra baja'], hold: ['Pausa', 'barra en el pecho'],
        ecc: ['Excéntrica', 'la barra sube frenada'], stretch: ['Estiramiento', 'brazos arriba']
      },
      segs: ['Baja', 'Pausa', 'Sube', 'Estira'],
      aria: 'Figura 3D haciendo el jalón al pecho con agarre abierto. Arrastra para girarla.',
      machine: 'pulldown', defaultMuscle: 'latU',
      view: { target: [0, 1.09, 0.03], fitH: 0.70, fitW: 0.69, floorZ: 0.35, shadow: 1.5, yaw: 2.62, pitch: 0.12 },
      kin: {
        legs: { thigh: [0.05, -0.02, 1], shin: [0, -1, -0.04], foot: null },
        gripHalf: 0.40, leanTop: 6, leanBot: 18, reachTop: 0.995, pulleyZ: 0.19,
        barBotY: 0.50, barClear: 0.03,
        scap: { elevTop: 0.04, deprBot: 0.012, protTop: 0.012, retrBot: 0.022, medialTop: 0.006, upRotTop: 40, upRotBot: -4 },
        pole: [[0.7, -0.3, 0.35], [0.9, -0.55, 0.15], [0.6, -1, -0.25]]
      },
      /* tier: 3 prime mover · 2 synergist · 1 support · 0 barely involved
         profile: 'joint:share', the joint load the muscle follows within the rep and its rank there. An estimate, not EMG: see effort.js */
      muscles: {
        latU: { tier: 3, profile: 'shoulder:1', does: 'Aduce el húmero: lleva el codo desde arriba hasta el costado.', note: 'Sus fibras corren casi horizontales desde la columna torácica hasta la axila.' },
        latM: { tier: 3, profile: 'shoulder:1', does: 'Aduce el húmero junto con el resto del dorsal.', note: 'Nace de la fascia toracolumbar, por eso la zona lumbar se ve tendinosa y no carnosa.' },
        latL: { tier: 3, profile: 'shoulder:1', does: 'Aduce el húmero desde la posición más alta.', note: 'En contracciones isométricas, estas fibras bajas se reclutaron de forma preferente al aducir con el brazo abducido (Paton y cols., 1995). En el jalón completo eso sigue siendo una hipótesis.', src: ['paton1995'] },
        teres: { tier: 2, profile: 'shoulder:0.7', does: 'Acompaña al dorsal en la aducción del húmero.', note: 'Signorile 2002 lo midió, pero su resumen no describe diferencias entre agarres.', src: ['signorile2002'] },
        trapL: { tier: 2, profile: 'scapDown:0.7', does: 'Deprime la escápula: baja el hombro antes de que el codo se doble.', note: 'El trapecio tuvo una activación similar con los tres anchos de agarre en Andersen 2014.', src: ['andersen2014'] },
        trapM: { tier: 2, profile: 'scapBack:0.7', does: 'Retrae la escápula al final del recorrido.', note: 'En Lusk 2010 su actividad no cambió con el tipo de agarre.', src: ['lusk2010'] },
        rhomb: { tier: 2, profile: 'scapBack:0.7', does: 'Retrae y rota la escápula hacia abajo.', note: 'Queda debajo del trapecio. Actívalo con «Capa profunda».' },
        deltP: { tier: 2, profile: 'shoulder:0.7', does: 'Ayuda a llevar el húmero hacia abajo y atrás.', note: 'En Signorile 2002, al tirar, trabajó menos en el jalón tras nuca que por delante.', src: ['signorile2002'] },
        brach: { tier: 2, profile: 'elbow:0.7', does: 'Flexiona el codo.', note: 'Se inserta en el cúbito, así que su trabajo no depende de si el agarre es prono o supino.' },
        brad: { tier: 2, quiet: true, profile: 'elbow:0.7', does: 'Flexiona el codo.', note: 'Corre por el borde radial del antebrazo.' },
        biceps: { tier: 2, profile: 'elbow:0.7', does: 'Flexiona el codo.', note: 'En Lusk 2010 su actividad no cambió entre agarre prono y supino. En Andersen 2014 fue algo mayor con agarre medio que con estrecho en la fase concéntrica.', src: ['lusk2010', 'andersen2014'] },
        infra: { tier: 1, profile: 'shoulder:0.4', does: 'Mantiene la cabeza del húmero centrada en la articulación.', note: 'En la fase excéntrica se activó más con agarre ancho que con estrecho (Andersen 2014).', src: ['andersen2014'] },
        triceps: { tier: 1, profile: 'shoulder:0.4', does: 'La cabeza larga cruza el hombro y ayuda a bajar el brazo.', note: 'En Signorile 2002, al tirar, se activó más con el jalón abierto por delante que con las otras variantes.', src: ['signorile2002'] },
        pec: { tier: 1, profile: 'shoulder:0.4', does: 'Ayuda a iniciar la aducción cuando el brazo está arriba.', note: 'En Signorile 2002, al tirar, trabajó menos en el jalón tras nuca que por delante.', src: ['signorile2002'] },
        forearm: { tier: 1, profile: 'grip:0.4', does: 'Mantienen el agarre en la barra.', note: 'Las correas no cambiaron la carga máxima, las repeticiones ni la activación del dorsal en 12 hombres entrenados (Valério 2021).', src: ['valerio2021'] },
        erector: { tier: 1, profile: 'spine:0.25', does: 'Estabilizan la columna mientras los brazos tiran.', note: 'El torso se inclina poco: de 6° a 18° en esta animación.' },
        abs: { tier: 1, profile: 'spine:0.4', does: 'Evita que el cable, que tira hacia arriba por delante, te eche el torso hacia atrás y te arquee la espalda.', note: '' },
        trapU: { tier: 0, profile: 'none', does: 'Se alarga cuando los hombros bajan.', note: 'Si los hombros suben hacia las orejas al tirar, está trabajando de más.' },
        deltM: { tier: 0, profile: 'none', does: 'Sin papel relevante en este movimiento.', note: '' },
        deltA: { tier: 0, profile: 'none', does: 'Sin papel relevante en este movimiento.', note: '' }
      },
      cues: [
        'Empieza bajando los hombros. Los codos se doblan después.',
        'Lleva los codos hacia abajo y hacia afuera, en dirección a los costados.',
        'Barra a la parte alta del pecho, con el pecho arriba y el torso apenas inclinado.',
        'Sube frenando la barra hasta estirar los brazos casi por completo, sin soltar la tensión.'
      ],
      errors: [
        ['Echar el torso muy atrás para bajar la barra', 'Baja el peso. La inclinación se queda pequeña y fija desde el principio.'],
        ['Tirar con los brazos y los hombros encogidos', 'Baja primero los hombros y piensa en llevar los codos hacia el suelo.'],
        ['Pasar la barra por detrás de la nuca', 'Tira por delante, hacia la parte alta del pecho.'],
        ['Soltar la barra al subir', 'Frénala hasta estirar los brazos; no dejes que las placas golpeen.']
      ],
      feel: 'Tensión a los lados de la espalda, debajo de las axilas. Es normal notar también los brazos; si solo los notas a ellos, baja el peso.',
      findings: [
        {
          title: 'El ancho del agarre cambia poco la activación del dorsal',
          body: 'Con agarre prono a 1×, 1,5× y 2× el ancho biacromial, la activación del dorsal, el trapecio y el infraespinoso fue similar en la repetición completa. Con el agarre ancho se movió menos carga (77 kg frente a 80 kg en 6RM). Un segundo estudio recomienda el agarre prono sea cual sea el ancho, y una revisión de 2026 encuentra resultados dispares.',
          level: 'limitada', src: ['andersen2014', 'lusk2010', 'difonza2026']
        },
        {
          title: 'La diferencia del agarre ancho aparece al subir la barra',
          body: 'En la fase excéntrica, el dorsal y el infraespinoso se activaron más con agarre ancho que con estrecho. Si eliges el abierto, no sueltes la barra al subir.',
          level: 'limitada', src: ['andersen2014']
        },
        {
          title: 'Prono activa más el dorsal que supino',
          body: 'El agarre prono dio mayor actividad del dorsal que el supino, con agarre ancho y con estrecho. El trapecio medio y el bíceps no cambiaron.',
          level: 'limitada', src: ['lusk2010']
        },
        {
          title: 'Por delante mejor que tras nuca',
          body: 'El jalón abierto por delante dio más actividad del dorsal que el cerrado, el supino y el tras nuca. Una revisión de 23 estudios coincide en que tirar por delante es lo que mejor resultado da de forma constante.',
          level: 'moderada', src: ['signorile2002', 'difonza2026']
        },
        {
          title: 'Fibras bajas del dorsal',
          body: 'Hay evidencia isométrica de que las fibras más bajas se reclutan más al aducir con el brazo abducido. No encontré mediciones por regiones en el jalón.',
          level: 'hipotesis', src: ['paton1995']
        },
        stopAt('para cuando tengas que echar el torso atrás para que la barra llegue al pecho.'),
        volume
      ],
      caveat: 'Los estudios de este ejercicio miden activación eléctrica (EMG) en muestras de 10 a 15 hombres. Más activación no garantiza más hipertrofia: ninguno midió crecimiento muscular.'
    },
    'remo-abierto': {
      name: 'Remo sentado en polea',
      variant: 'Agarre abierto',
      grip: 'Prono, barra recta, manos a unas 1,8× el ancho de hombros',
      actions: [
        ['Hombro', 'Abducción horizontal y extensión, con el codo abierto'],
        ['Escápula', 'Retracción'],
        ['Codo', 'Flexión']
      ],
      tempo: { con: 1.4, hold: 0.5, ecc: 2.0, stretch: 0.5, move: 'remo' },
      tempoWords: ['tirón', 'pausa', 'vuelta'],
      phases: {
        con: ['Concéntrica', 'la barra viene al pecho'], hold: ['Pausa', 'escápulas juntas'],
        ecc: ['Excéntrica', 'la barra vuelve frenada'], stretch: ['Estiramiento', 'brazos estirados']
      },
      segs: ['Tira', 'Pausa', 'Vuelve', 'Estira'],
      aria: 'Figura 3D haciendo el remo sentado en polea con agarre abierto. Arrastra para girarla.',
      machine: 'row', defaultMuscle: 'trapM',
      view: { target: [0, 0.90, 0.40], fitH: 0.74, fitW: 0.95, floorZ: 0.78, shadow: 2.1, yaw: 2.55, pitch: 0.14, narrow: { target: [0, 0.92, 0.28], fitH: 0.78, fitW: 0.64 } },
      kin: {
        type: 'row',
        legs: { thigh: [0.04, 0.17, 1], shin: [0, -0.55, 1], foot: [0, 0.55, 0.83] },
        gripHalf: 0.36, leanStart: -8, leanEnd: 5, reachStart: 0.995, barEndY: 0.30, barClear: 0.025, barRise: 0,
        lowPulley: [0.40, 1.42],
        scap: { start: [-0.008, 0.004, 0.035], end: [0, -0.004, -0.030], abdStart: 0.030, abdEnd: -0.012, upRotStart: 12, upRotEnd: -2 },
        pole: [[0.75, -0.6, 0.25], [0.9, -0.35, -0.3], [0.6, -0.2, -1]]
      },
      muscles: {
        trapM: { tier: 3, profile: 'scapBack:1', does: 'Retrae la escápula: junta los omóplatos al empezar el tirón y los aprieta al final.', note: 'Con agarre ancho se activó más que con estrecho, tanto al tirar como al volver (Padovan 2026).', src: ['padovan2026'] },
        rhomb: { tier: 3, profile: 'scapBack:1', does: 'Retrae la escápula junto con el trapecio medio.', note: 'En Lehman 2004, el grupo trapecio medio y romboides trabajó más en el remo sentado que en los jalones. Queda debajo del trapecio: actívalo con «Capa profunda».', src: ['lehman2004'] },
        deltP: { tier: 3, profile: 'shoulder:1', does: 'Lleva el codo hacia atrás con el brazo abierto (abducción horizontal).', note: 'Padovan 2026 lo midió, pero entre agarres solo describe un cambio en la zona del músculo que más se activa al volver, no en cuánto trabaja.', src: ['padovan2026'] },
        latU: { tier: 2, profile: 'shoulder:0.7', does: 'Extiende el húmero: ayuda a llevar el codo hacia atrás.', note: 'Con agarre ancho el dorsal se activó menos que con estrecho, en las dos fases (Padovan 2026).', src: ['padovan2026'] },
        latM: { tier: 2, profile: 'shoulder:0.7', does: 'Extiende el húmero junto con el resto del dorsal.', note: 'Con el codo abierto su línea de tracción queda menos alineada con el movimiento.' },
        latL: { tier: 2, profile: 'shoulder:0.7', does: 'Extiende el húmero junto con el resto del dorsal.', note: 'Padovan 2026 registró cómo se reparte la señal dentro del dorsal y no describe cambios con el agarre.', src: ['padovan2026'] },
        teres: { tier: 2, profile: 'shoulder:0.7', does: 'Acompaña al dorsal en la extensión del húmero.', note: '' },
        trapL: { tier: 2, profile: 'scapBack:0.7', does: 'Retrae y estabiliza la escápula contra el tórax.', note: 'Más activo con agarre ancho que con estrecho (Padovan 2026).', src: ['padovan2026'] },
        trapU: { tier: 2, profile: 'scapBack:0.7', does: 'Sostiene y retrae la escápula con el brazo abierto.', note: 'Fue el músculo con mayor diferencia a favor del agarre ancho en Padovan 2026.', src: ['padovan2026'] },
        deltM: { tier: 2, profile: 'shoulder:0.7', does: 'Mantiene el brazo abierto mientras el codo va hacia atrás.', note: 'Más activo con agarre ancho que con estrecho (Padovan 2026).', src: ['padovan2026'] },
        infra: { tier: 2, profile: 'shoulder:0.7', does: 'Ayuda en la abducción horizontal y centra la cabeza del húmero.', note: 'Papel asignado por su acción articular; no se midió en los estudios citados.' },
        brach: { tier: 2, profile: 'elbow:0.7', does: 'Flexiona el codo.', note: 'Se inserta en el cúbito, así que su trabajo no depende de si el agarre es prono o supino.' },
        brad: { tier: 2, profile: 'elbow:0.7', does: 'Flexiona el codo.', note: 'Corre por el borde radial del antebrazo.' },
        biceps: { tier: 2, profile: 'elbow:0.7', does: 'Flexiona el codo.', note: 'En Lehman 2004 su actividad no cambió entre jalones y remos.', src: ['lehman2004'] },
        erector: { tier: 1, profile: 'spine:0.4', does: 'Mantienen el torso erguido contra el tirón del cable.', note: 'Al volver, se activaron más con agarre ancho que con estrecho (Padovan 2026).', src: ['padovan2026'] },
        triceps: { tier: 1, profile: 'shoulder:0.4', does: 'La cabeza larga cruza el hombro y ayuda a extenderlo.', note: '' },
        forearm: { tier: 1, profile: 'grip:0.4', does: 'Mantienen el agarre en la barra.', note: 'Si el agarre falla antes que la espalda, limita la serie.' },
        abs: { tier: 1, profile: 'spine:0.25', does: 'Evita que el torso se vaya hacia atrás al tirar.', note: '' },
        pec: { tier: 0, profile: 'none', does: 'Se alarga al final del tirón.', note: '' },
        deltA: { tier: 0, profile: 'none', does: 'Sin papel relevante en este movimiento.', note: '' }
      },
      cues: [
        'Empieza juntando los omóplatos. Los codos se doblan después.',
        'Lleva los codos hacia atrás y hacia afuera, algo por debajo de los hombros.',
        'Barra a la parte baja del pecho, con el torso casi vertical.',
        'Vuelve frenando hasta estirar los brazos y deja que los omóplatos se separen.'
      ],
      errors: [
        ['Balancear el torso para mover más peso', 'Deja el torso casi quieto. Si se va hacia atrás, sobra peso.'],
        ['Encoger los hombros hacia las orejas', 'Mantén el cuello largo y lleva los omóplatos hacia atrás, no hacia arriba.'],
        ['Pegar los codos al cuerpo', 'Con este agarre van abiertos. Pegados, es otro remo, con más dorsal.'],
        ['Recortar la vuelta', 'Estira los brazos y deja que los omóplatos se separen antes de volver a tirar.']
      ],
      feel: 'Trabajo entre los omóplatos y en la parte de atrás del hombro. No debería molestar la zona lumbar.',
      findings: [
        {
          title: 'Ancho frente a estrecho: más trapecio, menos dorsal',
          body: 'Con agarre ancho se activaron más el trapecio superior, medio e inferior y el deltoides medio. Con agarre estrecho se activó más el dorsal ancho, en las dos fases. Los dos remos trabajan todos estos músculos: cambia el reparto, no la lista.',
          level: 'limitada', src: ['padovan2026']
        },
        {
          title: 'El remo sentado carga más la zona media de la espalda que el jalón',
          body: 'El grupo trapecio medio y romboides tuvo su mayor actividad en el remo sentado, por encima del jalón ancho y del jalón supino. Se midió en tramos isométricos, no en repeticiones completas.',
          level: 'limitada', src: ['lehman2004']
        },
        {
          title: 'Mover los omóplatos o dejarlos fijos: poca diferencia',
          body: 'Juntarlos a propósito no cambió la actividad del trapecio medio y los romboides. En otro estudio, remar con las escápulas fijas dio algo más de deltoides posterior al tirar, y más trapecio medio y dorsal al volver; el resto fue igual. Elige lo que te deje controlar mejor el peso.',
          level: 'limitada', src: ['lehman2004', 'padovan2025']
        },
        {
          title: 'Los erectores trabajan más al volver con agarre ancho',
          body: 'En la fase excéntrica, los erectores espinales se activaron más con agarre ancho que con estrecho.',
          level: 'limitada', src: ['padovan2026']
        },
        stopAt('para cuando necesites balancear el torso para mover la barra.'),
        volume
      ],
      caveat: 'Todo viene de estudios de activación eléctrica (EMG); la comparación entre agarres, de uno solo con 14 hombres. Más activación no garantiza más hipertrofia: ninguno de estos estudios midió crecimiento muscular.'
    },
    'sentadilla-hack': {
      name: 'Sentadilla hack',
      variant: 'Paralela',
      grip: 'Espalda apoyada en el respaldo, pies a la anchura de las caderas en el centro de la plataforma',
      actions: [
        ['Rodilla', 'Flexión al bajar, extensión al subir'],
        ['Cadera', 'Flexión al bajar, extensión al subir'],
        ['Tobillo', 'Flexión dorsal al bajar']
      ],
      tempo: { con: 2.2, hold: 0.4, ecc: 1.3, stretch: 0.6, move: 'hack' },
      tempoWords: ['bajada', 'pausa abajo', 'subida'],
      effortFlip: true,
      phases: {
        con: ['Excéntrica', 'bajas frenando'], hold: ['Pausa', 'abajo, cuádriceps estirado'],
        ecc: ['Concéntrica', 'empujas la plataforma'], stretch: ['Arriba', 'piernas casi estiradas']
      },
      segs: ['Baja', 'Pausa', 'Sube', 'Arriba'],
      hud: [['Rodilla', 'knee'], ['Cadera', 'hip'], ['Torso', 'lean']],
      aria: 'Figura 3D haciendo la sentadilla hack en máquina hasta la paralela. Arrastra para girarla.',
      machine: 'hack', defaultMuscle: 'vastLat',
      view: { target: [0, 0.80, 0.22], fitH: 0.86, fitW: 0.95, floorZ: 0.10, shadow: 1.8, noFade: true, yaw: 1.05, pitch: 0.12, contact: [0.9, Math.PI / 2],
        narrow: { target: [0, 0.82, 0.24], fitH: 0.92, fitW: 0.80 } },
      kin: {
        type: 'squat',
        lean: 42, hipY0: 0.86, footFwd: 50, reachTop: 0.993, ankleHalf: 0.17, kneeBottom: 58,
        footDir: [0.18, 0.12, 0.98], kneePole: [0.3, 0.35, 1],
        gripHalf: 0.25, handles: [0, 0.43, 0.22], armPole: [0.7, -1, 0.35]
      },
      muscles: {
        vastLat: { tier: 3, profile: 'knee:1', does: 'Extiende la rodilla y empuja la plataforma. Es el más grande de los cuatro del cuádriceps.', note: 'En sentadilla, los extensores de la rodilla crecieron igual con recorrido completo que con medio (Kubo 2019).', src: ['kubo2019'] },
        vastMed: { tier: 3, profile: 'knee:1', does: 'Extiende la rodilla junto al vasto lateral.', note: 'Forma el relieve de la cara interna del muslo, justo encima de la rodilla.' },
        rectFem: { tier: 2, profile: 'knee:0.7', does: 'Extiende la rodilla, pero también flexiona la cadera, así que en la sentadilla se acorta por un lado y se alarga por el otro.', note: 'No creció con la sentadilla (Kubo 2019) ni con la prensa (Kinoshita 2026), aunque el resto del cuádriceps sí.', src: ['kubo2019', 'kinoshita2026'] },
        gluteMax: { tier: 2, profile: 'hip:0.7', does: 'Extiende la cadera al subir, sobre todo desde la parte más baja.', note: 'Con sentadilla libre completa creció más que con media (6,7% frente a 2,2%, Kubo 2019). Con prensa creció un 15,4% (Kinoshita 2026).', src: ['kubo2019', 'kinoshita2026'] },
        adductor: { tier: 2, profile: 'hip:0.7', does: 'El aductor mayor ayuda a extender la cadera cuando está muy flexionada.', note: 'También creció más con sentadilla completa que con media (Kubo 2019, sentadilla libre).', src: ['kubo2019'] },
        hamstr: { tier: 1, profile: 'hip:0.4', does: 'Estabilizan la rodilla y la cadera; su largo cambia poco porque cruzan las dos articulaciones.', note: 'No crecieron con la sentadilla en Kubo 2019.', src: ['kubo2019'] },
        gastroc: { tier: 1, profile: 'ankle:0.4', does: 'Estabilizan el tobillo y la rodilla.', note: '' },
        soleus: { tier: 1, profile: 'ankle:0.4', does: 'Controla el tobillo mientras la rodilla avanza.', note: '' },
        erector: { tier: 1, profile: 'spine:0.25', does: 'Mantienen la espalda contra el respaldo.', note: 'En la hack trabajaron menos que en la sentadilla libre, aun con más carga (Clark 2019).', src: ['clark2019'] },
        abs: { tier: 1, profile: 'spine:0.4', does: 'Estabilizan el tronco.', note: 'El recto abdominal fue el único músculo del tronco que trabajó igual que en la sentadilla libre, y solo al subir (Clark 2019).', src: ['clark2019'] }
      },
      cues: [
        'Espalda y cadera pegadas al respaldo durante todo el recorrido.',
        'Baja frenando hasta que los muslos queden paralelos a la plataforma.',
        'Rodillas en la misma dirección que las puntas de los pies.',
        'Empuja con todo el pie y para justo antes de bloquear las rodillas.'
      ],
      errors: [
        ['Despegar la cadera del respaldo abajo', 'Baja solo hasta donde la pelvis siga apoyada.'],
        ['Juntar las rodillas al subir', 'Empújalas en la dirección de las puntas de los pies.'],
        ['Levantar los talones', 'Reparte el peso en todo el pie. Si aún se levantan, sube un poco los pies en la plataforma.'],
        ['Bloquear las rodillas de golpe arriba', 'Para un poco antes de estirarlas del todo y encadena la siguiente.']
      ],
      feel: 'Esfuerzo en la parte delantera de los muslos, más fuerte cuanto más bajas. El glúteo ayuda al salir de abajo.',
      findings: [
        {
          title: 'Bajar más hace crecer más glúteo y aductores, no más cuádriceps',
          body: 'En 10 semanas, la sentadilla completa aumentó el glúteo mayor y los aductores más que la media. Los extensores de la rodilla crecieron igual con las dos, y ni el recto femoral ni los isquiotibiales cambiaron. Se midió con sentadilla libre: en la hack es una extrapolación.',
          level: 'limitada', src: ['kubo2019']
        },
        {
          title: 'Ni la sentadilla ni la prensa hicieron crecer el recto femoral',
          body: 'Ni diez semanas de sentadilla ni doce de prensa lo hicieron crecer, aunque el resto del cuádriceps sí creció. La extensión de rodilla lo aumentó un 13,2%. Si buscas el cuádriceps completo, suma una extensión.',
          level: 'moderada', src: ['kubo2019', 'kinoshita2026']
        },
        {
          title: 'La hack carga menos el tronco que la sentadilla libre',
          body: 'Con la misma carga relativa, la sentadilla libre activó más los músculos del tronco que la hack, aunque en la hack se movió más peso. Es una buena opción si quieres cargar las piernas sin que el tronco sea el límite.',
          level: 'limitada', src: ['clark2019']
        },
        stopAt('para cuando la subida se vuelva muy lenta o la cadera se despegue del respaldo.'),
        volume
      ],
      caveat: 'No encontré estudios de EMG que comparen la hack con otras sentadillas en cuádriceps y glúteo. Los papeles de cada músculo vienen de su acción articular y de estudios con sentadilla libre y prensa.'
    }
  };

  /* Deep hack squat: same machine and muscles as the parallel one; the sled travels further, to about 140° of knee flexion. */
  const hack = exercises['sentadilla-hack'], hm = hack.muscles;
  const vary = (m, over) => Object.assign({}, m, over);
  exercises['sentadilla-hack-profunda'] = Object.assign({}, hack, {
    variant: 'Profunda',
    grip: 'Espalda apoyada en el respaldo, pies a la anchura de las caderas; la cadera baja por debajo de las rodillas',
    tempo: { con: 2.6, hold: 0.4, ecc: 1.6, stretch: 0.6, move: 'hackProfunda' },
    phases: {
      con: ['Excéntrica', 'bajas frenando'], hold: ['Pausa', 'abajo del todo, sin rebotar'],
      ecc: ['Concéntrica', 'empujas la plataforma'], stretch: ['Arriba', 'piernas casi estiradas']
    },
    aria: 'Figura 3D haciendo la sentadilla hack profunda en máquina. Arrastra para girarla.',
    kin: Object.assign({}, hack.kin, { kneeBottom: 40, deep: true }),
    muscles: Object.assign({}, hm, {
      vastLat: vary(hm.vastLat, { does: 'Extiende la rodilla desde una posición más estirada que en la paralela.', note: 'Bajar a 120° de rodilla dio más crecimiento que quedarse en 60° (Bloomquist 2013), pero pasar de 90° a 140° ya no sumó en los extensores de la rodilla (Kubo 2019).', src: ['bloomquist2013', 'kubo2019'] }),
      gluteMax: vary(hm.gluteMax, { does: 'Extiende la cadera desde una flexión mayor que en la paralela.', note: 'Creció más bajando a 140° que a 90° (Kubo 2019). Una revisión concluye que la sentadilla lo hace crecer tanto si llega a la paralela como si es completa (Krause Neto 2025).', src: ['kubo2019', 'krause2025'] }),
      adductor: vary(hm.adductor, { note: 'Creció más bajando a 140° que a 90° (Kubo 2019, sentadilla libre).' }),
      soleus: vary(hm.soleus, { does: 'Controla el tobillo, que aquí necesita bastante flexión dorsal.' })
    }),
    cues: [
      'Baja hasta donde puedas sin que la pelvis se despegue del respaldo. Ese es tu límite.',
      'Talones siempre apoyados. Si se levantan, sube un poco los pies en la plataforma.',
      'Frena abajo: no rebotes contra las pantorrillas.',
      'Usa menos peso que en la paralela y para justo antes de bloquear las rodillas.'
    ],
    errors: [
      ['Bajar más de lo que permite tu cadera', 'Si la pelvis se enrolla o se despega del respaldo, sube un poco: ese es tu fondo.'],
      ['Rebotar abajo', 'Frena el último tramo y haz una pausa corta antes de empujar.'],
      ['Usar el mismo peso que en la paralela', 'El fondo es la parte más dura. Quita peso hasta controlarlo.'],
      ['Levantar los talones en el fondo', 'Sube un poco los pies en la plataforma o reduce la profundidad.']
    ],
    feel: 'Muslos muy cargados en el fondo y más glúteo que en la paralela al empezar a subir. Un dolor punzante en la rodilla o en la ingle es señal de parar.',
    findings: [
      {
        title: 'Lo que ganas frente a la paralela: quizá glúteo y aductores',
        body: 'Bajar a 140° de rodilla hizo crecer más el glúteo mayor y los aductores que bajar a 90°. Una revisión de 2025 concluye que el glúteo crece con las dos, hasta la paralela y completa. No encontré estudios que comparen una hack profunda con una paralela.',
        level: 'limitada', src: ['kubo2019', 'krause2025']
      },
      {
        title: 'Para el cuádriceps, bajar poco sí es peor; bajar más que la media no sumó',
        body: 'La sentadilla hasta 120° hizo crecer más la cara anterior del muslo que la de 60°. En otro estudio, la de 140° y la de 90° dieron el mismo crecimiento de los extensores de la rodilla. Son dos estudios de 17 hombres cada uno.',
        level: 'limitada', src: ['bloomquist2013', 'kubo2019']
      }
    ].concat(hack.findings.slice(1, 3), [stopAt('para cuando no puedas frenar el último tramo de la bajada o la pelvis se despegue del respaldo.'), volume]),
    caveat: 'Los estudios de profundidad citados usan sentadilla con barra. Aplicarlos a la hack es una extrapolación. Además, en esta máquina la paralela ya flexiona la rodilla unos 122°, más que la sentadilla media de los estudios (90°): la diferencia entre las dos puede ser menor.'
  });

  const kneeView = { target: [0, 0.86, 0.06], fitH: 0.80, fitW: 0.98, floorZ: -0.10, shadow: 1.6, tower: Math.PI, contact: [0.9, Math.PI / 2],
    narrow: { target: [0, 0.82, 0.36], fitH: 0.88, fitW: 0.78 } };

  exercises['extension-rodilla'] = {
    name: 'Extensión de rodilla',
    variant: 'Máquina',
    grip: 'Sentado y algo reclinado, rodillo sobre los tobillos, manos en las asas',
    actions: [['Rodilla', 'Extensión'], ['Cadera', 'Fija, a unos 70° de flexión']],
    tempo: { con: 1.4, hold: 0.5, ecc: 2.2, stretch: 0.5, move: 'extension' },
    tempoWords: ['subida', 'pausa arriba', 'bajada'],
    phases: {
      con: ['Concéntrica', 'estiras las rodillas'], hold: ['Pausa', 'rodillas casi estiradas'],
      ecc: ['Excéntrica', 'bajas frenando'], stretch: ['Estiramiento', 'rodillas bien flexionadas']
    },
    segs: ['Sube', 'Pausa', 'Baja', 'Estira'],
    hud: [['Rodilla', 'knee'], ['Cadera', 'hip'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo la extensión de rodilla en máquina. Arrastra para girarla.',
    machine: 'knee', defaultMuscle: 'rectFem',
    view: vary(kneeView, { yaw: 0.98, pitch: 0.24 }),
    kin: { type: 'knee', lean: 25, hipY: 0.74, thighUp: 5, kneeStart: 105, kneeEnd: 4, gripHalf: 0.27, handles: [0, 0.75, 0.02], armPole: [0.5, 0, -1] },
    muscles: {
      rectFem: { tier: 3, profile: 'knee:1', does: 'Extiende la rodilla. Como la cadera no se mueve, todo lo que se acorta sirve para estirar la rodilla.', note: 'Creció un 13,2% con extensión y un 1,1% con prensa (Kinoshita 2026). Reclinarse ayuda: creció más con la cadera a 40° que a 90° (Larsen 2025).', src: ['kinoshita2026', 'larsen2025'] },
      vastLat: { tier: 3, profile: 'knee:1', does: 'Extiende la rodilla. No cruza la cadera, así que inclinar el torso no lo cambia.', note: 'Creció igual con la cadera a 40° que a 90° (Larsen 2025).', src: ['larsen2025'] },
      vastMed: { tier: 3, profile: 'knee:1', does: 'Extiende la rodilla y ayuda a centrar la rótula.', note: 'No se midió en el estudio de Larsen.' },
      abs: { tier: 1, profile: 'knee:0.4', does: 'Ayuda a mantener la pelvis pegada al asiento.', note: '' }
    },
    cues: [
      'Alinea la rodilla con el eje de giro de la máquina.',
      'Reclina el respaldo si la máquina lo permite: favorece al recto femoral.',
      'Estira hasta casi bloquear, sin despegar la cadera del asiento.',
      'Baja frenando hasta flexionar bien las rodillas.'
    ],
    errors: [
      ['Levantar la cadera del asiento', 'Sujétate a las asas y baja el peso hasta que la cadera se quede quieta.'],
      ['Lanzar el peso con impulso', 'Empieza cada repetición sin tirón y sube a ritmo constante.'],
      ['Quedarte en la mitad de arriba', 'Vuelve hasta flexionar bien las rodillas: es la parte que más conviene no perder.'],
      ['Rodilla desalineada con el eje', 'Ajusta el respaldo hasta que la rodilla quede a la altura del eje de la máquina.']
    ],
    feel: 'Quemazón en la parte delantera del muslo, sobre todo cerca de estirar la rodilla. No debe doler dentro de la rodilla.',
    findings: [
      {
        title: 'Reclinarte hace crecer más el recto femoral',
        body: 'Con la cadera a 40° de flexión, el recto femoral creció más que con la cadera a 90°. El vasto lateral creció igual en las dos. Eran hombres sin experiencia. La figura está a medio camino, a unos 70°.',
        level: 'limitada', src: ['larsen2025']
      },
      {
        title: 'Cubre lo que la prensa y la sentadilla dejan corto',
        body: 'Una pierna entrenó con extensión y la otra con prensa durante 12 semanas. El recto femoral creció un 13,2% con extensión y un 1,1% con prensa; los vastos crecieron parecido con las dos. La prensa, a cambio, sumó glúteo y aductor mayor. Con sentadilla tampoco creció el recto femoral en otro estudio.',
        level: 'limitada', src: ['kinoshita2026', 'kubo2019']
      },
      {
        title: 'No recortes la parte de abajo',
        body: 'En dos estudios, trabajar solo de 65° a 30° de flexión dio menos crecimiento que trabajar de 100° a 65°. El recorrido completo quedó igual que la mitad de abajo en uno y por detrás en algunas zonas en el otro. Los dos son del mismo grupo y con mujeres sin experiencia; un metaanálisis de 12 estudios encontró diferencias triviales entre entrenar con el músculo más largo o más corto.',
        level: 'moderada', src: ['pedrosa2022', 'pedrosa2025', 'varovic2025']
      },
      stopAt('para cuando ya no puedas estirar la rodilla sin levantar la cadera o dar un tirón.'), volume
    ],
    caveat: 'El vasto intermedio también extiende la rodilla, pero queda oculto bajo el recto femoral y no se dibuja. La barra de esfuerzo supone una máquina de polea redonda, con la misma resistencia en todo el recorrido; muchas la hacen más dura en unas zonas que en otras.'
  };

  exercises['curl-femoral-sentado'] = {
    name: 'Curl femoral sentado',
    variant: 'Máquina',
    grip: 'Sentado con la espalda apoyada, almohadilla sobre los muslos y rodillo detrás de los tobillos',
    actions: [['Rodilla', 'Flexión'], ['Cadera', 'Fija, a unos 85° de flexión']],
    tempo: { con: 1.4, hold: 0.5, ecc: 2.2, stretch: 0.5, move: 'curl' },
    tempoWords: ['flexión', 'pausa', 'vuelta'],
    phases: {
      con: ['Concéntrica', 'flexionas las rodillas'], hold: ['Pausa', 'talones atrás, rodillas flexionadas'],
      ecc: ['Excéntrica', 'vuelves frenando'], stretch: ['Estiramiento', 'piernas casi estiradas']
    },
    segs: ['Flexiona', 'Pausa', 'Vuelve', 'Estira'],
    hud: [['Rodilla', 'knee'], ['Cadera', 'hip'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo el curl femoral sentado en máquina. El asiento es translúcido para ver los isquiotibiales. Arrastra para girarla.',
    machine: 'knee', defaultMuscle: 'bicFem',
    view: vary(kneeView, { target: [0, 0.88, 0.06], yaw: 1.25, pitch: -0.12 }),
    kin: { type: 'knee', curl: true, lean: 10, hipY: 0.78, thighUp: 5, kneeStart: 8, kneeEnd: 106, gripHalf: 0.27, handles: [0, 0.80, 0.08], armPole: [0.5, 0, -1] },
    muscles: {
      bicFem: { tier: 3, profile: 'knee:1', does: 'Flexiona la rodilla. Su cabeza larga cruza la cadera, y estar sentado la mantiene estirada.', note: 'La cabeza corta no cruza la cadera: es la única parte que no ganó más sentado que tumbado (Maeo 2021).', src: ['maeo2021'] },
      semiten: { tier: 3, see: [0.8, -0.45], profile: 'knee:1', does: 'Flexiona la rodilla y la gira hacia dentro.', note: 'Cruza la cadera y la rodilla, así que se beneficia de trabajar sentado (Maeo 2021).', src: ['maeo2021'] },
      semimem: { tier: 3, see: [0.8, -0.45], quiet: true, profile: 'knee:1', does: 'Flexiona la rodilla junto al semitendinoso, que lo cubre en parte.', note: 'Cruza la cadera y la rodilla, así que se beneficia de trabajar sentado (Maeo 2021).', src: ['maeo2021'] },
      gastroc: { tier: 2, edge: 0.02, profile: 'knee:0.7', does: 'También cruza la rodilla por detrás y ayuda a flexionarla.', note: 'Papel asignado por su acción articular; no viene de los estudios citados.' }
    },
    cues: [
      'Alinea la rodilla con el eje de giro y ajusta firme la almohadilla de los muslos.',
      'Empieza con las piernas casi estiradas: ahí el isquiotibial está más largo.',
      'Lleva los talones hacia abajo y atrás sin que la cadera se levante.',
      'Vuelve frenando hasta casi estirar.'
    ],
    errors: [
      ['Dejar floja la almohadilla de los muslos', 'Ajústala firme: los muslos no deben subir al flexionar.'],
      ['Echar el torso atrás o levantar la cadera', 'Espalda en el respaldo y cadera pesada en el asiento.'],
      ['Volver de golpe', 'Frena la vuelta hasta casi estirar las piernas.'],
      ['Empezar con las rodillas ya dobladas', 'Coloca el rodillo para salir con las piernas casi estiradas.']
    ],
    feel: 'Tensión en la parte de atrás del muslo, con un estiramiento claro al volver. Si se te sube el gemelo, relaja los pies y baja el peso.',
    findings: [
      {
        title: 'Sentado crecen más que tumbado',
        body: 'En 12 semanas, los isquiotibiales aumentaron un 14% con el curl sentado y un 9% con el tumbado, comparando una pierna con la otra. Sentado, la cadera flexionada los mantiene más estirados.',
        level: 'limitada', src: ['maeo2021']
      },
      {
        title: 'La sentadilla no los sustituye',
        body: 'Diez semanas de sentadilla, completa o media, no aumentaron los isquiotibiales. En otro estudio, nueve semanas de sentadilla o de hip thrust apenas los cambiaron. Si tu día de pierna es sobre todo hack, necesitan su propio ejercicio.',
        level: 'moderada', src: ['kubo2019', 'plotkin2023']
      },
      stopAt('para cuando la cadera se levante del asiento o ya no llegues a flexionar del todo.'), volume
    ],
    caveat: 'Maeo 2021 comparó dos curl, no el curl con el peso muerto rumano. El asiento se dibuja translúcido para que se vean los músculos. La barra de esfuerzo supone una máquina de polea redonda, con la misma resistencia en todo el recorrido.'
  };

  exercises['peso-muerto-rumano'] = {
    name: 'Peso muerto rumano',
    variant: 'Barra',
    grip: 'De pie, pies a la anchura de las caderas, agarre prono por fuera de las piernas',
    actions: [['Cadera', 'Flexión al bajar, extensión al subir'], ['Rodilla', 'Algo flexionada, casi fija'], ['Espalda', 'Recta: sostiene, no se mueve']],
    tempo: { con: 2.4, hold: 0.3, ecc: 1.4, stretch: 0.5, move: 'rumano' },
    tempoWords: ['bajada', 'pausa abajo', 'subida'],
    effortFlip: true,
    phases: {
      con: ['Excéntrica', 'la cadera va hacia atrás'], hold: ['Pausa', 'isquiotibiales estirados'],
      ecc: ['Concéntrica', 'empujas la cadera adelante'], stretch: ['Arriba', 'cadera extendida']
    },
    segs: ['Baja', 'Pausa', 'Sube', 'Arriba'],
    hud: [['Cadera', 'hip'], ['Rodilla', 'knee'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo el peso muerto rumano con barra. Arrastra para girarla.',
    machine: 'barbell', defaultMuscle: 'bicFem',
    view: { target: [0, 0.89, 0], fitH: 1.0, fitW: 0.92, floorZ: 0, shadow: 1.6, noFade: true, yaw: 2.2, pitch: 0.12, contact: [2.3, Math.PI / 2],
      narrow: { target: [0, 0.94, 0], fitH: 1.08, fitW: 0.70 } },
    kin: { type: 'hinge', shinTop: 2, shinBot: -0.5, thighTop: 4, thighBot: 28, leanTop: 1, leanBot: -68, ankleHalf: 0.13, gripHalf: 0.26, armReach: 0.998 },
    muscles: {
      bicFem: { tier: 3, profile: 'hip:1', does: 'Extiende la cadera. Abajo está muy estirado, porque la cadera se flexiona y la rodilla casi no.', note: 'Solo trabaja la cabeza larga: la corta no cruza la cadera.' },
      semiten: { tier: 3, profile: 'hip:1', does: 'Extiende la cadera junto a los otros isquiotibiales.', note: 'En Morin 2025 respondió sobre todo al curl nórdico, no al peso muerto con piernas rígidas.', src: ['morin2025'] },
      semimem: { tier: 3, profile: 'hip:1', does: 'Extiende la cadera desde una posición muy estirada.', note: 'Es el isquiotibial que más respondió al peso muerto con piernas rígidas: creció un 11,2% en 9 semanas (Morin 2025) y entre un 5,7% y un 7,4% en 10 semanas haciendo solo la bajada (Kawama 2024).', src: ['morin2025', 'kawama2024'] },
      gluteMax: { tier: 3, profile: 'hip:1', does: 'Extiende la cadera para volver a ponerte de pie.', note: 'A carga máxima, su activación no fue distinta de la del hip thrust (Delgado 2019).', src: ['delgado2019'] },
      adductor: { tier: 2, profile: 'hip:0.7', does: 'El aductor mayor ayuda a extender la cadera cuando está flexionada.', note: 'Papel asignado por su acción articular; no viene de los estudios citados.' },
      erector: { tier: 2, profile: 'spine:0.7', does: 'Mantienen la espalda recta sin moverse. Cuanto más te inclinas, más trabajan.', note: '' },
      latU: { tier: 1, profile: 'shoulder:0.4', does: 'Mantiene la barra pegada a las piernas.', note: '' },
      latM: { tier: 1, profile: 'shoulder:0.4', does: 'Mantiene la barra pegada a las piernas.', note: '' },
      latL: { tier: 1, profile: 'shoulder:0.4', does: 'Mantiene la barra pegada a las piernas.', note: '' },
      trapM: { tier: 1, profile: 'scapBack:0.4', does: 'Evita que los hombros se vayan hacia delante.', note: '' },
      trapL: { tier: 1, profile: 'scapBack:0.4', does: 'Ayuda a fijar las escápulas.', note: '' },
      forearm: { tier: 1, profile: 'grip:0.4', labelSide: -1, does: 'Sostienen la barra.', note: 'Si fallan antes que los isquiotibiales, usa correas.' }
    },
    cues: [
      'Lleva la cadera hacia atrás, como para cerrar una puerta. No pienses en bajar la barra.',
      'Barra pegada a los muslos y a las tibias todo el tiempo.',
      'Rodillas algo flexionadas y casi quietas. Espalda recta, cuello alineado.',
      'Baja hasta donde llegues sin redondear la espalda, y sube apretando el glúteo.'
    ],
    errors: [
      ['Redondear la espalda abajo', 'Para la bajada un poco antes. El límite lo ponen tus isquiotibiales, no el suelo.'],
      ['Convertirlo en una sentadilla', 'Las rodillas se quedan casi quietas; lo que viaja hacia atrás es la cadera.'],
      ['Separar la barra de las piernas', 'Llévala rozando los muslos. Lejos del cuerpo, la espalda carga más.'],
      ['Echarte hacia atrás al terminar', 'Acaba de pie y recto, con el glúteo apretado, sin arquear la espalda.']
    ],
    feel: 'Estiramiento fuerte en la parte de atrás del muslo al bajar, y glúteo al subir. Si lo notas sobre todo en la zona lumbar, acorta el recorrido y revisa la espalda.',
    findings: [
      {
        title: 'Complementa al curl, no lo repite',
        body: 'Con peso muerto a piernas rígidas creció sobre todo el semimembranoso (11%); con curl nórdico, el semitendinoso (24%). En total, los isquiotibiales crecieron un 7% y un 11%, sin diferencia clara entre los dos. Otro estudio con piernas rígidas también vio crecer el semimembranoso. Son ejercicios parecidos a los del atlas, no los mismos.',
        level: 'limitada', src: ['morin2025', 'kawama2024']
      },
      {
        title: 'Trabaja la cadera, no el cuádriceps',
        body: 'A carga máxima activó el glúteo de forma parecida al hip thrust, y el vasto lateral menos que la sentadilla. Es EMG de 8 hombres, no crecimiento.',
        level: 'limitada', src: ['delgado2019']
      },
      stopAt('para cuando la espalda empiece a redondearse, aunque a las piernas les quede fuerza. Si falla el agarre, usa correas.'), volume
    ],
    caveat: 'No encontré estudios que midan crecimiento con el peso muerto rumano en concreto. Lo más cercano es el de piernas rígidas, que flexiona menos las rodillas.'
  };

  const legView = { target: [0, 0.66, 0.05], fitH: 0.74, fitW: 0.70, shadow: 1.5, floorZ: 0 };
  exercises['elevacion-talones'] = {
    name: 'Elevación de pantorrilla',
    variant: 'De pie',
    grip: 'De pie en la máquina, puntas de los pies sobre el escalón y rodillas estiradas',
    actions: [['Tobillo', 'Flexión plantar: de talón bajo a puntillas'], ['Rodilla', 'Estirada, para que trabajen los gemelos']],
    tempo: { con: 1.2, hold: 0.6, ecc: 2.0, stretch: 0.8, move: 'gemelo' },
    tempoWords: ['subida', 'pausa arriba', 'bajada'],
    phases: {
      con: ['Concéntrica', 'subes a puntillas'], hold: ['Pausa', 'de puntillas, gemelos acortados'],
      ecc: ['Excéntrica', 'bajas frenando'], stretch: ['Estiramiento', 'talón por debajo del escalón']
    },
    segs: ['Sube', 'Pausa', 'Baja', 'Estira'],
    hud: [['Tobillo', 'ankle'], ['Rodilla', 'knee'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo la elevación de talones de pie en máquina. Arrastra para girarla.',
    machine: 'calf', defaultMuscle: 'gasMed',
    view: vary(legView, { target: [0, 0.56, 0.02], fitH: 0.56, yaw: 2.42, pitch: 0.10, contact: [2.6, Math.PI / 2], narrow: { target: [0, 0.56, 0], fitH: 0.60, fitW: 0.38 } }),
    kin: { type: 'ankle', pivot: 'ball', stepY: 0.20, pitchStart: -18, pitchEnd: 36, footHalf: 0.12, hipZ: -0.08, lean: 0, gripHalf: 0.25, handles: [0, 0.43, 0.22], armPole: [0.7, -1, 0.35] },
    muscles: {
      gasMed: { tier: 3, profile: 'ankle:1', does: 'Levanta el talón. Cruza la rodilla, así que tenerla estirada lo mantiene largo.', note: 'De pie creció un 9,2%; sentado, un 0,6% (Kinoshita 2023).', src: ['kinoshita2023'] },
      gasLat: { tier: 3, profile: 'ankle:1', does: 'Levanta el talón junto al gemelo medial.', note: 'De pie creció un 12,4%; sentado, un 1,7% (Kinoshita 2023).', src: ['kinoshita2023'] },
      soleus: { tier: 3, profile: 'ankle:1', does: 'Levanta el talón. Está debajo de los gemelos y no cruza la rodilla.', note: 'Creció poco y parecido de pie (2,1%) que sentado (2,9%), según Kinoshita 2023.', src: ['kinoshita2023'] }
    },
    cues: [
      'Baja el talón por debajo del escalón y quédate un momento ahí.',
      'Rodillas estiradas, sin bloquearlas con fuerza.',
      'Sube todo lo que puedas, repartiendo el peso hacia el dedo gordo.',
      'Baja frenando, sin rebotar.'
    ],
    errors: [
      ['Rebotar abajo', 'Haz una pausa con el talón bajo antes de cada subida.'],
      ['Hacer solo la parte de arriba', 'Usa un peso que te deje bajar del todo el talón.'],
      ['Doblar las rodillas para ayudarte', 'Mantenlas estiradas: dobladas, los gemelos trabajan más cortos.'],
      ['Volcar el pie hacia fuera', 'Reparte el peso entre el dedo gordo y el segundo.']
    ],
    feel: 'Estiramiento en la pantorrilla abajo y quemazón en la parte alta de la pierna, donde están los gemelos. No debe doler el tendón de Aquiles.',
    findings: [
      {
        title: 'De pie, no sentado',
        body: 'Una pierna entrenó de pie y la otra sentada durante 12 semanas. De pie, los gemelos crecieron entre un 9% y un 12%; sentado, casi nada. El sóleo creció poco, entre un 2% y un 3%, en las dos. Si haces un solo ejercicio de pantorrilla, que sea de pie.',
        level: 'limitada', src: ['kinoshita2023']
      },
      {
        title: 'No recortes la parte de abajo',
        body: 'Hacer solo la mitad baja del recorrido hizo crecer más el gemelo medial (15%) que el recorrido completo (7%) o la mitad alta (3%). En el lateral no hubo diferencia clara con el recorrido completo. Fue en mujeres jóvenes y en prensa. Ojo: un metaanálisis de 12 estudios encontró diferencias triviales entre entrenar con el músculo más largo o más corto.',
        level: 'limitada', src: ['kassiano2023', 'varovic2025']
      },
      stopAt('para cuando ya no puedas subir ni la mitad del recorrido o empieces a doblar las rodillas.'), volume
    ],
    caveat: 'El esfuerzo calculado es mayor abajo porque ahí el talón queda más lejos del apoyo; de puntillas la palanca se acorta. El ángulo del tobillo es positivo de puntillas y negativo con el talón bajo.'
  };

  exercises['elevacion-puntas'] = {
    name: 'Elevación de tibial',
    variant: 'En pared',
    grip: 'Espalda y glúteos contra la pared, talones a unos 30 cm de ella, piernas estiradas',
    actions: [['Tobillo', 'Flexión dorsal: la punta sube hacia la espinilla'], ['Rodilla', 'Estirada']],
    tempo: { con: 0.9, hold: 0.6, ecc: 1.6, stretch: 0.4, move: 'tibial' },
    tempoWords: ['subida', 'pausa arriba', 'bajada'],
    phases: {
      con: ['Concéntrica', 'levantas las puntas'], hold: ['Pausa', 'puntas arriba, tibial acortado'],
      ecc: ['Excéntrica', 'bajas frenando'], stretch: ['Estiramiento', 'pies planos']
    },
    segs: ['Sube', 'Pausa', 'Baja', 'Estira'],
    hud: [['Tobillo', 'ankle'], ['Rodilla', 'knee'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo la elevación de puntas apoyada en la pared. Arrastra para girarla.',
    machine: 'wall', defaultMuscle: 'tibAnt',
    view: vary(legView, { target: [0, 0.38, 0.02], fitH: 0.53, yaw: 0.85, pitch: 0.16, contact: [0.7, Math.PI / 2], narrow: { target: [0, 0.38, 0.02], fitH: 0.56, fitW: 0.36 } }),
    kin: { type: 'ankle', pivot: 'heel', stepY: 0, pitchStart: 0, pitchEnd: -30, footHalf: 0.12, hipZ: -0.26, lean: 0, armPole: [0.4, 0, -1] },
    muscles: {
      tibAnt: { tier: 3, profile: 'ankle:1', does: 'Levanta la punta del pie. Es el músculo carnoso justo por fuera de la espinilla.', note: 'Al caminar, frena la caída del pie después de apoyar el talón.' },
      extDig: { tier: 2, profile: 'ankle:0.7', does: 'Levanta los dedos y ayuda a subir el pie.', note: 'Papel asignado por su acción articular.' }
    },
    cues: [
      'Cuanto más lejos de la pared pongas los pies, más difícil es.',
      'Sube las puntas todo lo que puedas, apoyado solo en los talones.',
      'No dobles las rodillas ni despegues la cadera de la pared.',
      'Baja frenando hasta que casi toque el suelo.'
    ],
    errors: [
      ['Doblar las rodillas para subir más', 'Déjalas estiradas. Solo se mueve el tobillo.'],
      ['Despegar la cadera de la pared', 'Mantén espalda y glúteos apoyados toda la serie.'],
      ['Dejar caer las puntas', 'Baja frenando: la bajada también cuenta.'],
      ['Subir solo los dedos', 'Levanta toda la parte delantera del pie, no solo los dedos.']
    ],
    feel: 'Quemazón justo por fuera de la espinilla. Si el dolor está en el hueso y sigue después de entrenar, para y consúltalo.',
    findings: [
      {
        title: 'Hay muy poca evidencia de que crezca con entrenamiento',
        body: 'En el estudio que encontré con adultos sanos, 8 semanas de entrenamiento aumentaron la fuerza para levantar el pie en la mayoría de los grupos, pero el tamaño del tibial no cambió. Tampoco cambió el de la pantorrilla, así que quizá el plan fue corto o suave. No usó este ejercicio contra la pared.',
        level: 'limitada', src: ['psatha2017']
      },
      {
        title: 'Para qué sí tiene sentido',
        body: 'Es una forma sencilla de trabajar un músculo que los demás ejercicios del atlas apenas usan. Se recomienda a menudo para la espinilla y la rodilla, pero no encontré un estudio que lo pruebe con este ejercicio.',
        level: 'hipotesis', src: []
      },
      stopAt('para cuando las puntas ya no suban ni la mitad o empieces a doblar las rodillas.')
    ],
    caveat: 'El esfuerzo calculado es mayor justo al despegar las puntas; arriba la palanca es menor, aunque se sienta duro porque el músculo está muy acortado. Con la pared solo cargas tu propio peso. Para progresar: aleja los pies, hazlo a una pierna o usa una máquina o barra para tibial. El ángulo del tobillo parte de unos 17° con el pie plano, porque la pierna está inclinada, y baja hasta unos −16° con la punta arriba.'
  };

  exercises['hip-thrust'] = {
    name: 'Hip thrust',
    variant: 'Barra',
    grip: 'Parte alta de la espalda en el borde del banco, pies a la anchura de las caderas, barra con almohadilla en el pliegue de la cadera',
    actions: [['Cadera', 'Extensión al subir, flexión al bajar'], ['Rodilla', 'Sigue doblada, algo más de 90°'], ['Espalda', 'Gira sobre el banco sin arquearse']],
    tempo: { con: 1.3, hold: 0.7, ecc: 2.1, stretch: 0.4, move: 'empuje' },
    tempoWords: ['subida', 'pausa arriba', 'bajada'],
    segs: ['Sube', 'Aprieta', 'Baja', 'Abajo'],
    phases: {
      con: ['Concéntrica', 'subes la cadera'], hold: ['Bloqueo', 'aprieta el glúteo arriba'],
      ecc: ['Excéntrica', 'bajas frenando'], stretch: ['Abajo', 'cadera flexionada, sin tocar el suelo']
    },
    hud: [['Cadera', 'hip'], ['Rodilla', 'knee'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo hip thrust con barra, con la espalda en un banco. Arrastra para girarla.',
    machine: 'thrust', defaultMuscle: 'gluteMax',
    view: { target: [0, 0.42, -0.10], fitH: 0.72, fitW: 1.02, floorZ: -0.1, shadow: 1.9, noFade: true, yaw: 1.25, pitch: 0.07, contact: [Math.PI / 2, 0.6],
      narrow: { target: [0, 0.42, -0.12], fitH: 0.8, fitW: 0.86 } },
    kin: { type: 'thrust', benchY: 0.44, benchZ: -0.36, edge: 0.024, contactY: 0.36, leanBot: 46, leanTop: 88, kneeTop: 97, ankleHalf: 0.17, toeOut: 12, kneeOut: 0.3, barY: 0.012, gripHalf: 0.31, armPole: [1, -0.2, -0.2] },
    muscles: {
      gluteMax: { tier: 3, profile: 'hip:1', does: 'Extiende la cadera y levanta la barra.', note: 'En 9 semanas creció de forma parecida con hip thrust que con sentadilla (Plotkin 2023).', src: ['plotkin2023'] },
      bicFem: { tier: 2, profile: 'hip:0.7', does: 'La cabeza larga ayuda a extender la cadera, pero con la rodilla tan doblada está acortada y aporta menos.', note: 'En una comparación con la sentadilla se activó más (Contreras 2015), pero los isquiotibiales apenas crecieron en 9 semanas (Plotkin 2023).', src: ['contreras2015', 'plotkin2023'] },
      semiten: { tier: 2, profile: 'hip:0.7', does: 'Ayuda a extender la cadera desde una posición acortada.', note: '' },
      semimem: { tier: 2, profile: 'hip:0.7', does: 'Ayuda a extender la cadera desde una posición acortada.', note: '' },
      adductor: { tier: 2, profile: 'hip:0.7', does: 'El aductor mayor ayuda a extender la cadera, sobre todo abajo.', note: 'Creció más con sentadilla que con hip thrust (Plotkin 2023).', src: ['plotkin2023'] },
      erector: { tier: 2, profile: 'spine:0.7', does: 'Mantienen la espalda recta entre el banco y la cadera.', note: '' },
      vastLat: { tier: 2, profile: 'knee:0.7', does: 'Empuja el suelo evitando que la rodilla se doble más.', note: 'Su activación no fue distinta de la de la sentadilla en Contreras 2015, pero el cuádriceps creció más con sentadilla (Plotkin 2023).', src: ['contreras2015', 'plotkin2023'] },
      vastMed: { tier: 2, profile: 'knee:0.7', does: 'Empuja el suelo junto al vasto lateral.', note: '' },
      rectFem: { tier: 1, profile: 'knee:0.4', does: 'Ayuda en la rodilla, aunque a la vez tira de la cadera en contra del movimiento.', note: '' },
      forearm: { tier: 1, profile: 'grip:0.25', quiet: true, labelSide: -1, does: 'Sujetan la barra para que no ruede.', note: '' }
    },
    cues: [
      'Apoya el borde del banco justo debajo de las escápulas y pon los pies donde las tibias queden verticales arriba.',
      'Sube empujando con todo el pie, hasta que el torso y los muslos queden en línea.',
      'Barbilla recogida y costillas abajo. Mira hacia delante, no al techo.',
      'Baja frenando, sin dejar caer la cadera.'
    ],
    errors: [
      ['Arquear la zona lumbar arriba', 'Termina con el glúteo, no con la espalda: costillas abajo y barbilla recogida.'],
      ['Pies demasiado lejos o demasiado cerca', 'Muévelos hasta que la tibia quede vertical con la cadera arriba.'],
      ['Quedarte a medias', 'Sube hasta que la cadera esté extendida. Si no llegas, quita peso.'],
      ['Barra sin almohadilla', 'Usa una almohadilla gruesa y colócala en el pliegue de la cadera, no sobre el abdomen.']
    ],
    feel: 'El glúteo, sobre todo al apretar arriba. Si lo notas más en los isquiotibiales, acerca un poco los pies; si es en el cuádriceps, aléjalos; si es en la zona lumbar, baja el peso y no arquees.',
    findings: [
      {
        title: 'Hace crecer el glúteo de forma parecida a la sentadilla',
        body: 'En 34 personas sin experiencia, nueve semanas de hip thrust o de sentadilla dieron un crecimiento parecido del glúteo. La sentadilla hizo crecer más el cuádriceps y los aductores. Una revisión posterior concluye que varios ejercicios de cadera hacen crecer el glúteo.',
        level: 'limitada', src: ['plotkin2023', 'krause2025']
      },
      {
        title: 'La cadera hace más fuerza abajo que arriba',
        body: 'Dos estudios midieron la fuerza que hace la cadera: es mayor al empezar a subir y baja hacia el bloqueo, hasta quedar en un tercio en uno de ellos. En cambio, en otro estudio con 20 mujeres, la actividad eléctrica del glúteo fue mayor en el último tercio. Puede que arriba, con el músculo acortado, haga falta más señal para dar menos fuerza; esos estudios no lo comprobaron.',
        level: 'moderada', src: ['brazil2021', 'otsuka2021', 'mccurdy2021']
      },
      {
        title: 'Activa más el glúteo que la sentadilla, pero eso no asegura que crezca más',
        body: 'Una revisión de 12 estudios encontró más actividad de glúteo y bíceps femoral que en la sentadilla. Aun así, en el estudio que midió ambas cosas, la actividad del primer día no predijo de forma consistente el crecimiento.',
        level: 'moderada', src: ['neto2019', 'contreras2015', 'plotkin2023']
      },
      {
        title: 'Sumarlo a la prensa y al peso muerto dio más glúteo',
        body: 'En 33 mujeres sin experiencia, 10 semanas: el grosor del glúteo aumentó un 9,3% con hip thrust añadido y un 6,0% sin él. Como se sumó un ejercicio, no se sabe si la causa fue el hip thrust o el trabajo extra.',
        level: 'limitada', src: ['kassiano2024']
      },
      stopAt('para cuando ya no llegues a extender la cadera del todo, o cuando empieces a arquear la espalda para terminar.'), volume
    ],
    caveat: 'El reparto entre cadera y rodilla es un cálculo con una barra de 100 kg: depende de cuánto empujes los pies hacia delante, y eso cambia de una persona a otra. A la rodilla le pone un mínimo, porque en los estudios trabajó todo el recorrido. En Brazil 2021 la caída del esfuerzo de la cadera al subir fue mayor que la que da este cálculo.'
  };

  /* The two triceps exercises share the machine's idea and most of the muscles; what changes is where the arm points. */
  const lateral = { tier: 3, profile: 'elbow:1', does: 'Extiende el codo. No cruza el hombro, así que subir o bajar el brazo no cambia cuánto se estira.', note: '' };
  exercises['triceps-polea'] = {
    name: 'Extensión de tríceps en polea',
    variant: 'Barra recta',
    grip: 'De pie frente a la polea alta, agarre prono a la anchura de los hombros, codos junto al costado',
    actions: [['Codo', 'Extensión al bajar, flexión al subir'], ['Hombro', 'Quieto, brazo junto al torso'], ['Torso', 'Algo inclinado, quieto']],
    tempo: { con: 1.1, hold: 0.5, ecc: 2.0, stretch: 0.4, move: 'triceps' },
    tempoWords: ['bajada', 'pausa abajo', 'subida'],
    segs: ['Estira', 'Aprieta', 'Vuelve', 'Arriba'],
    phases: {
      con: ['Concéntrica', 'estiras los codos'], hold: ['Contracción', 'brazos casi estirados'],
      ecc: ['Excéntrica', 'subes frenando'], stretch: ['Arriba', 'codos doblados, sin adelantarlos']
    },
    hud: [['Codo', 'elbow'], ['Hombro', 'shoulder'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo extensión de tríceps en polea alta con barra. Arrastra para girarla.',
    machine: 'pushdown', defaultMuscle: 'triLat',
    view: { target: [0, 1.28, 0.14], fitH: 0.92, fitW: 0.74, floorZ: 0.2, shadow: 1.6, yaw: 2.3, pitch: 0.1, contact: [Math.PI / 2, 2.4],
      narrow: { target: [0, 1.08, 0.1], fitH: 1.16, fitW: 0.62 } },
    kin: { type: 'triceps', lean: -9, shin: 7, thigh: 8, ankleHalf: 0.13, toeOut: 8, raise: 14, elbowOut: 2, scap: [0, -0.012, 0], upRot: 0, bendStart: 112, bendEnd: 10, gripHalf: 0.21, pulley: [2.045, 0.60] },
    muscles: {
      triLat: vary(lateral, { note: 'Junto con la medial creció un 10,5% en 12 semanas con el brazo abajo (Maeo 2023).', src: ['maeo2023'] }),
      triMed: vary(lateral, { note: 'Está debajo de las otras dos: solo asoma cerca del codo.' }),
      triLong: { tier: 3, profile: 'elbow:1', does: 'Extiende el codo y ayuda a mantener el brazo junto al cuerpo. Con el brazo abajo está poco estirada.', note: 'Creció un 19,6% en 12 semanas con el brazo abajo y un 28,5% con el brazo por encima de la cabeza (Maeo 2023). Con el brazo abajo fue la cabeza con más fuerza y actividad en un estudio de 10 personas (Kholinne 2018).', src: ['maeo2023', 'kholinne2018'] },
      latU: { tier: 1, profile: 'shoulderDown:0.4', quiet: true, does: 'Evita que el cable se lleve el brazo hacia delante.', note: '' },
      latM: { tier: 1, profile: 'shoulderDown:0.4', does: 'Evita que el cable se lleve el brazo hacia delante.', note: '' },
      latL: { tier: 1, profile: 'shoulderDown:0.4', quiet: true, does: 'Evita que el cable se lleve el brazo hacia delante.', note: '' },
      teres: { tier: 1, profile: 'shoulderDown:0.4', does: 'Mantiene el brazo pegado al costado.', note: '' },
      deltP: { tier: 1, profile: 'shoulderDown:0.4', does: 'Ayuda a que el codo no se adelante.', note: '' },
      abs: { tier: 1, profile: 'abs:0.4', does: 'Evita que el cable te enderece.', note: '' },
      forearm: { tier: 1, profile: 'grip:0.25', labelSide: -1, does: 'Mantienen las muñecas rectas sobre la barra.', note: '' }
    },
    cues: [
      'Inclina un poco el torso desde la cadera y deja las rodillas sueltas.',
      'Codos junto al costado, quietos: solo se mueve el antebrazo.',
      'Estira hasta casi bloquear el codo y aprieta un instante.',
      'Sube frenando hasta que las manos queden a la altura del pecho.'
    ],
    errors: [
      ['Adelantar los codos al subir', 'Detén la subida cuando el antebrazo pase un poco de la horizontal. Si el codo se adelanta, el hombro le quita trabajo al tríceps.'],
      ['Empujar con el cuerpo', 'Si tienes que echarte encima de la barra, quita peso.'],
      ['Doblar las muñecas', 'Muñeca recta, en línea con el antebrazo.'],
      ['Quedarte a medias abajo', 'Estira el codo casi del todo en cada repetición.']
    ],
    feel: 'La parte de atrás del brazo. Si lo notas en el hombro o en el pecho, estás empujando con el cuerpo: baja el peso y fija los codos.',
    findings: [
      {
        title: 'Funciona, pero con el brazo arriba creció más',
        body: 'En 21 adultos que entrenaron cada brazo de una forma, 12 semanas en polea hicieron crecer el tríceps un 13,9% con el brazo junto al cuerpo y un 19,9% por encima de la cabeza. Entrenaron un brazo cada vez, de 90 a 0° de codo.',
        level: 'limitada', src: ['maeo2023']
      },
      {
        title: 'Cambiar el tipo de mango no cambió la actividad del tríceps',
        body: 'Se comparó un mango normal con dos de bola: la actividad de las cabezas larga y lateral no cambió, solo la de algunos músculos del antebrazo. En la práctica, elige el que te resulte cómodo. Ese estudio no comparó la barra con la cuerda.',
        level: 'limitada', src: ['rendos2016']
      },
      {
        title: 'Las tres cabezas se cansan a un ritmo parecido',
        body: 'En 25 personas llevadas hasta el fallo, las tres cabezas se fatigaron a un ritmo comparable con los tres pesos (30, 45 y 60% 1RM) y las tres velocidades probadas. Con más peso o más velocidad, las tres se cansaron antes. Mide cansancio, no crecimiento.',
        level: 'limitada', src: ['hussain2020']
      },
      stopAt('para cuando los codos empiecen a adelantarse o tengas que empujar con el cuerpo.'), volume
    ],
    caveat: 'El esfuerzo es mayor con el codo cerca de 90° y menor abajo, porque el antebrazo queda casi en línea con el cable y la palanca se acorta. Cambia según lo lejos que te pongas de la polea. El cálculo usa 20 kg.'
  };

  exercises['triceps-sobre-cabeza'] = {
    name: 'Extensión de tríceps sobre la cabeza',
    variant: 'Polea baja, de espaldas',
    grip: 'De espaldas a la polea baja, brazos junto a la cabeza, agarre prono algo más estrecho que los hombros. También se puede hacer con cuerda',
    actions: [['Codo', 'Extensión al subir, flexión al bajar'], ['Hombro', 'Quieto, brazo apuntando arriba'], ['Torso', 'Algo inclinado, quieto']],
    tempo: { con: 1.2, hold: 0.4, ecc: 2.2, stretch: 0.5, move: 'tricepsAlto' },
    tempoWords: ['subida', 'pausa arriba', 'bajada'],
    segs: ['Extiende', 'Aprieta', 'Vuelve', 'Abajo'],
    phases: {
      con: ['Concéntrica', 'estiras los codos'], hold: ['Contracción', 'brazos casi estirados'],
      ecc: ['Excéntrica', 'vuelves frenando'], stretch: ['Estiramiento', 'manos detrás de la cabeza']
    },
    hud: [['Codo', 'elbow'], ['Hombro', 'shoulder'], ['Torso', 'lean']],
    aria: 'Figura 3D haciendo extensión de tríceps por encima de la cabeza, de espaldas a una polea baja. Arrastra para girarla.',
    machine: 'lowCable', defaultMuscle: 'triLong',
    view: { target: [0, 1.30, -0.12], fitH: 0.96, fitW: 0.82, floorZ: -0.3, shadow: 1.8, yaw: 0.5, pitch: 0.08, tower: Math.PI, contact: [Math.PI / 2, 2.4],
      narrow: { target: [0, 1.12, -0.06], fitH: 1.22, fitW: 0.64 } },
    kin: { type: 'triceps', lean: -15, split: [0.12, -0.30], rearKnee: 9, shin: 9, thigh: 10, ankleHalf: 0.12, toeOut: 6, raise: 176, elbowOut: -3, scap: [-0.004, 0.03, 0.005], upRot: 45, bendStart: 122, bendEnd: 8, gripHalf: 0.16, pulley: [0.32, -0.85] },
    muscles: {
      triLong: { tier: 3, profile: 'elbow:1', does: 'Extiende el codo. Es la única cabeza que cruza el hombro, y con el brazo arriba está muy estirada.', note: 'Creció un 28,5% en 12 semanas con el brazo arriba y un 19,6% con el brazo abajo (Maeo 2023).', src: ['maeo2023'] },
      triLat: vary(lateral, { note: 'Junto con la medial creció un 14,6% con el brazo arriba y un 10,5% con el brazo abajo (Maeo 2023).', src: ['maeo2023'] }),
      triMed: vary(lateral, { note: 'Según un modelo con datos de 10 personas, con el hombro a 90° o más hizo más fuerza que las otras dos (Kholinne 2018).', src: ['kholinne2018'] }),
      latU: { tier: 1, profile: 'shoulderDown:0.4', quiet: true, does: 'Evita que el cable se lleve los brazos hacia atrás.', note: '' },
      latM: { tier: 1, profile: 'shoulderDown:0.4', does: 'Evita que el cable se lleve los brazos hacia atrás.', note: '' },
      latL: { tier: 1, profile: 'shoulderDown:0.4', quiet: true, does: 'Evita que el cable se lleve los brazos hacia atrás.', note: '' },
      abs: { tier: 1, profile: 'abs:0.25', does: 'Mantiene firme el tronco para que la espalda no se arquee.', note: '' },
      forearm: { tier: 1, profile: 'grip:0.25', labelSide: -1, does: 'Sostienen la barra detrás de la cabeza.', note: '' }
    },
    cues: [
      'De espaldas a la polea, da un paso adelante para tensar el cable. Deja un pie delante y otro detrás, e inclina un poco el torso.',
      'Brazos al lado de la cabeza, quietos. Los codos miran hacia delante, no hacia los lados.',
      'Estira los codos hasta casi bloquearlos, hacia arriba y adelante.',
      'Vuelve frenando hasta notar el estiramiento detrás del brazo.'
    ],
    errors: [
      ['Arquear la espalda', 'Costillas abajo y abdomen firme. Si no puedes, quita peso.'],
      ['Abrir los codos hacia los lados', 'Llévalos hacia delante hasta donde el hombro lo permita sin molestias.'],
      ['Mover los brazos', 'El brazo se queda quieto; solo se mueve el antebrazo.'],
      ['Acortar la vuelta', 'Vuelve con control hasta doblar bien los codos, sin perder la postura ni forzar el hombro.']
    ],
    feel: 'Con los codos doblados, estiramiento en la parte de atrás del brazo, cerca de la axila; al extenderlos, esfuerzo del tríceps. Si molesta el hombro o el codo, usa cuerda, baja el peso o quédate con la versión de brazo abajo.',
    findings: [
      {
        title: 'Hizo crecer más el tríceps que con el brazo abajo',
        body: 'Doce semanas en polea, un brazo de cada forma, en 21 adultos: el tríceps creció un 19,9% con el brazo arriba y un 13,9% con el brazo junto al cuerpo. La cabeza larga, un 28,5% y un 19,6%. Las otras dos se midieron juntas: 14,6% y 10,5%. Y eso con entre un 34 y un 39% menos de peso.',
        level: 'limitada', src: ['maeo2023']
      },
      {
        title: 'Con el brazo arriba, no está claro qué cabeza trabaja más',
        body: 'Un estudio calculó con un modelo que, con el hombro a 90° o más, la cabeza medial hace más fuerza que las otras dos. Otro midió más actividad de la cabeza larga a 90° que a 0°, al final de una contracción mantenida, pero no probó el brazo por encima de la cabeza. Participaron 10 personas en cada uno y ninguno midió crecimiento.',
        level: 'limitada', src: ['kholinne2018', 'davidson2010']
      },
      {
        title: 'Por qué crecería más',
        body: 'La explicación habitual es que la cabeza larga trabaja más estirada. Pero también crecieron más las otras dos, que no cambian de longitud con el hombro, así que ese estiramiento, por sí solo, no lo explica.',
        level: 'hipotesis', src: ['maeo2023']
      },
      stopAt('para cuando la espalda empiece a arquearse o los codos se abran.'), volume
    ],
    caveat: 'El esfuerzo es mayor con el codo a unos 80 o 90° y menor con los brazos casi estirados. El cálculo usa 13 kg, un tercio menos que en la versión de brazo abajo, parecido a la diferencia del estudio de Maeo. Ese estudio entrenó de 90 a 0° de codo; aquí el codo se dobla más, y ese tramo extra no se midió en él.'
  };

  const AREAS = { Espalda: ['jalon-abierto', 'remo-abierto'], Muslo: ['sentadilla-hack', 'sentadilla-hack-profunda', 'extension-rodilla', 'curl-femoral-sentado', 'peso-muerto-rumano'], 'Glúteo': ['hip-thrust'], Brazo: ['triceps-polea', 'triceps-sobre-cabeza'], 'Pierna baja': ['elevacion-talones', 'elevacion-puntas'] };
  Object.keys(AREAS).forEach((a) => AREAS[a].forEach((k) => { exercises[k].area = a; }));

  const levels = {
    solida: 'Evidencia sólida',
    moderada: 'Evidencia moderada',
    limitada: 'Evidencia limitada',
    hipotesis: 'Hipótesis'
  };

  root.ATLAS_DATA = { muscles, tiers, sources, exercises, levels, defaultExercise: 'jalon-abierto' };
})(typeof window !== 'undefined' ? window : globalThis);
