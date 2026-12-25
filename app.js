/*
 * app.js - logique du simulateur d'emprunt immobilier
 *
 * Ce fichier fait le lien entre les curseurs du formulaire HTML, les
 * calculs financiers et le graphique Chart.js. À chaque modification,
 * il met à jour les libellés accessibles, les résultats et la courbe
 * du capital restant dû.
 *
 * Organisation :
 * 1. Mise en forme des montants
 * 2. Références vers les éléments HTML
 * 3. Assistance pour les curseurs accessibles
 * 4. Configuration du graphique
 * 5. Calcul et affichage des résultats
 * 6. Écoute des interactions utilisateur
 */

/* 1. Formateurs en euros : utilisés partout pour éviter des écritures
   de prix incohérentes. L'affichage français peut inclure des espaces
   insécables et utilise une virgule comme séparateur décimal. */
const fmtEur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmtEur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* 2. Curseurs : document.getElementById() transforme une balise HTML
   en objet JavaScript manipulable. La propriété value contient la
   valeur choisie par l'utilisateur. */
const sliderRevenu = document.getElementById('slider-revenu');
const sliderTaux = document.getElementById('slider-taux');
const sliderAssurance = document.getElementById('slider-assurance');
const sliderDuree = document.getElementById('slider-duree');

/* Zones où sont affichées les valeurs des curseurs et les résultats. */
const valRevenu = document.getElementById('val-revenu');
const valTaux = document.getElementById('val-taux');
const valAssurance = document.getElementById('val-assurance');
const valDuree = document.getElementById('val-duree');
const pctInfo = document.getElementById('pct-info');
const valCoeff = document.getElementById('val-coeff');

const resMensualite = document.getElementById('res-mensualite');
const resCapital = document.getElementById('res-capital');
const resInterets = document.getElementById('res-interets');

/* 3. Accessibilité : aria-valuetext donne aux lecteurs d'écran une
   version lisible de la valeur du curseur, avec son unité. */
function setSliderText(slider, value) {
  slider.setAttribute('aria-valuetext', value);
}

/* Limite la fréquence des mises à jour du graphique pendant qu'un
   curseur est déplacé rapidement. Le délai est remis à zéro à chaque
   nouvel appel, et seule la dernière modification déclenche le calcul. */
function debounce(fn, wait = 150) {
  let t;
  return function(...args) {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

/* 4. Construction du graphique. ctx désigne la zone de dessin du
   canvas HTML, puis chart reçoit les données, couleurs et options. */
const ctx = document.getElementById('amortizationChart').getContext('2d');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [{
      label: 'Capital restant dû (€)',
      data: [],
      borderColor: '#1e3a8a',
      backgroundColor: 'rgba(59, 130, 246, 0.12)',
      fill: true,
      tension: 0.25,
      borderWidth: 2,
      pointRadius: 2,
      pointHoverRadius: 6
    }]
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (item) => ' Capital restant : ' + fmtEur0.format(item.raw)
        }
      }
    },
    scales: {
      x: {
        title: { display: true, text: 'Années écoulées' },
        grid: { display: false }
      },
      y: {
        title: { display: true, text: 'Montant restant dû' },
        ticks: {
          callback: (v) => fmtEur0.format(v)
        }
      }
    }
  }
});

/* Remplace les données du graphique puis demande à Chart.js de redessiner
   la courbe sans lancer l'animation. */
function applyChart(labels, data) {
  chart.data.labels = labels;
  chart.data.datasets[0].data = data;
  chart.update('none');
}

const debouncedApplyChart = debounce(applyChart, 200);

/*
 * 5. Fonction principale de calcul.
 *
 * instantChart indique si le graphique doit être redessiné immédiatement
 * ou après le délai du debouncer. Les curseurs utilisent la seconde option
 * pendant le glissement, puis une mise à jour immédiate lors du relâchement.
 */
function update(instantChart = false) {
  const revenu = parseFloat(sliderRevenu.value);
  const tauxNominal = parseFloat(sliderTaux.value) / 100;
  const tauxAssurance = parseFloat(sliderAssurance.value) / 100;
  const tauxGlobal = tauxNominal + tauxAssurance;

  const dureeAnnees = parseInt(sliderDuree.value, 10);

  /* Le changement de nombre décimal vers unité française est réalisé
     ici uniquement pour l'affichage ; les calculs gardent des nombres. */
  const revenuLabel = fmtEur0.format(revenu);
  const tauxLabel = (tauxNominal * 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
  const assuranceLabel = (tauxAssurance * 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
  const dureeLabel = dureeAnnees + ' ans';

  valRevenu.textContent = revenuLabel;
  valTaux.textContent = tauxLabel;
  valAssurance.textContent = assuranceLabel;
  setSliderText(sliderAssurance, assuranceLabel);

  valDuree.textContent = dureeLabel;

  setSliderText(sliderRevenu, revenuLabel);
  setSliderText(sliderTaux, tauxLabel);
  setSliderText(sliderDuree, dureeLabel);

  /* Règle HCSF simplifiée : 35 % du revenu annuel deviennent 35 % / 12
     pour obtenir une mensualité maximale. */
  const mensualiteMax = (revenu * 0.35) / 12;
  pctInfo.textContent = fmtEur2.format(mensualiteMax);

  /* i est le taux mensuel utilisé par les formules financières.
     n est le nombre total de mensualités. */
  const i = tauxGlobal / 12;
  const n = dureeAnnees * 12;

  /* Coefficient d'actualisation : il indique combien d'euros peuvent être
     empruntés pour une mensualité maximale de 1 euro. */
  const coeff = (i > 0) ? (1 - Math.pow(1 + i, -n)) / i : n;

  if (valCoeff) {
    valCoeff.textContent = coeff.toLocaleString('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  /* Capacité = mensualité maximale × coefficient d'actualisation.
     Les intérêts affichés correspondent à toutes les échéances moins
     le capital emprunté. */
  const capital = mensualiteMax * coeff;
  const totalRembourse = mensualiteMax * n;
  const totalInterets = Math.max(0, totalRembourse - capital);

  resMensualite.textContent = fmtEur2.format(mensualiteMax);
  resCapital.textContent = fmtEur0.format(capital);
  resInterets.textContent = fmtEur0.format(totalInterets);

  /* Construction annuelle du capital restant dû. Pour chaque année,
     le calcul reprend depuis le début du prêt et évalue le nombre de
     mensualités écoulées. Math.max(0, ...) évite un solde négatif dû
     aux arrondis numériques. */
  const labels = [];
  const crdData = [];
  for (let yr = 0; yr <= dureeAnnees; yr++) {
    labels.push('Année ' + yr);
    const mElapsed = yr * 12;
    const crd = (i > 0)
      ? capital * Math.pow(1 + i, mElapsed) - mensualiteMax * ((Math.pow(1 + i, mElapsed) - 1) / i)
      : capital - mensualiteMax * mElapsed;
    crdData.push(Math.max(0, Math.round(crd)));
  }

  if (instantChart) {
    applyChart(labels, crdData);
  } else {
    debouncedApplyChart(labels, crdData);
  }
}

/* 6. Événements :
   - input : se déclenche pendant le déplacement du curseur ;
   - change : se déclenche à la fin de l'interaction.
   Cette combinaison rend les nombres réactifs tout en limitant les
   redessinages du graphique après la valeur finale. */
sliderRevenu.addEventListener('input', () => update(false));
sliderTaux.addEventListener('input', () => update(false));
sliderDuree.addEventListener('input', () => update(false));

sliderRevenu.addEventListener('change', () => update(true));
sliderTaux.addEventListener('change', () => update(true));
sliderDuree.addEventListener('change', () => update(true));

sliderAssurance.addEventListener('input', () => update(false));
sliderAssurance.addEventListener('change', () => update(true));

update(true);
