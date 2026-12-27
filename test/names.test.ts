// Authors' names: which part is the family name, and which names are groups.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bibtexName, contributors, isEtAl, readContributor, splitName, surnameFirst } from "../server/services/names.js";

const family = (name: string): string => splitName(name).family;
const plain = (text: string): string => text;

test("a name is split at its last word, with the particles before it", () => {
  assert.deepEqual(splitName("Heather Piwowar"), { family: "Piwowar", given: "Heather" });
  assert.deepEqual(splitName("  Jason   R Priem "), { family: "Priem", given: "Jason R" });
  assert.equal(family("Ludo van der Waltman"), "van der Waltman");
  assert.equal(family("Miriam Di Nunzio"), "Di Nunzio");
  assert.equal(family("Yves VAN DE PEER"), "VAN DE PEER");
  assert.equal(family("Aziza Al Rawahi"), "Al Rawahi");
  assert.equal(family("Iliana Brodziak De Los Reyes"), "De Los Reyes");
  assert.equal(family("Ma. Louise Antonette N. De Las Peñas"), "De Las Peñas");
  assert.equal(family("Talha bin Sarwar"), "bin Sarwar");
  assert.equal(family("Aristotle"), "Aristotle");
  // A particle cannot be the whole given name
  assert.deepEqual(splitName("Van Morrison"), { family: "Morrison", given: "Van" });
});

test("a capital does not make a particle of a name", () => {
  assert.deepEqual(splitName("Hung Van Nguyen"), { family: "Nguyen", given: "Hung Van" });
  assert.deepEqual(splitName("Thi Le Nguyen"), { family: "Nguyen", given: "Thi Le" });
  assert.equal(family("Wen Bin Wei"), "Wei");
  assert.equal(family("Jong Do Seo"), "Seo");
  assert.equal(family("Ralph E Horne"), "Horne");
  // A Flemish "Van" is one, though
  assert.equal(family("Toon Van Gorp"), "Van Gorp");
});

test("two family names joined by a word stay together", () => {
  assert.deepEqual(splitName("José Ortega y Gasset"), { family: "Ortega y Gasset", given: "José" });
  assert.deepEqual(splitName("Ana Mara de Oliveira e Silva"), { family: "de Oliveira e Silva", given: "Ana Mara" });
  assert.equal(family("Xavier María Triadó i Ivern"), "Triadó i Ivern");
});

test("a name that ends in initials is family name first", () => {
  assert.deepEqual(splitName("Groth P"), { family: "Groth", given: "P" });
  assert.deepEqual(splitName("Smith JA"), { family: "Smith", given: "JA" });
  assert.deepEqual(splitName("Borovikova E.A."), { family: "Borovikova", given: "E.A." });
  assert.deepEqual(splitName("van der Berg J"), { family: "van der Berg", given: "J" });
  assert.deepEqual(splitName("Chairma Lakshmi K R"), { family: "Chairma Lakshmi", given: "K R" });
  // Capitals that are a family name
  assert.deepEqual(splitName("Eun Young LEE"), { family: "LEE", given: "Eun Young" });
  assert.deepEqual(splitName("Xiaopeng LI"), { family: "LI", given: "Xiaopeng" });
  assert.deepEqual(splitName("Laiza LIMPIN"), { family: "LIMPIN", given: "Laiza" });
  // The initials came first
  assert.deepEqual(splitName("J. K. Rowling"), { family: "Rowling", given: "J. K." });
  assert.deepEqual(splitName("S. C"), { family: "C", given: "S." });
});

test("a name with a comma is already in order, and a suffix is told apart", () => {
  assert.deepEqual(splitName("Piwowar, Heather"), { family: "Piwowar", given: "Heather" });
  assert.deepEqual(splitName("AHMED, MARWA,"), { family: "AHMED", given: "MARWA" });
  assert.deepEqual(splitName("Martin Luther King Jr."), { family: "King", given: "Martin Luther", suffix: "Jr." });
  assert.deepEqual(splitName("Clifford R. Jack, Jr."), { family: "Jack", given: "Clifford R.", suffix: "Jr." });
  assert.deepEqual(splitName("Jack, Jr., Clifford R."), { family: "Jack", given: "Clifford R.", suffix: "Jr." });
  assert.deepEqual(splitName("Jack, Clifford R., Jr."), { family: "Jack", given: "Clifford R.", suffix: "Jr." });
  assert.deepEqual(splitName("Henry Ford II"), { family: "Ford", given: "Henry", suffix: "II" });
  // ERIC's oldest records are in capitals
  assert.deepEqual(splitName("BREWIN, CHARLES E., JR."), { family: "BREWIN", given: "CHARLES E.", suffix: "JR." });
  // A stray comma inside the given names
  assert.deepEqual(splitName("Creemers, Bert, P. M."), { family: "Creemers", given: "Bert P. M." });
});

test("a group's name is kept whole, and a person's is not taken for one", () => {
  for (const group of [
    "The RESPOND Study Group", "SUNRRISE Study Group", "Interdisciplinary Plant Science Consortium", "on behalf of the COACT group",
    "The UPMC REMAP-COVID Group, on behalf of the REMAP-CAP Investigators", "Vaccination60+ study group", "CoDaP investigators",
    "Directorate-General for Environment", "Barcelona Declaration on Open Research Information", "On Behalf Of The SnotWatch Collaboration Group",
    "for the Pediatric Acute & Critical care Medicine Asian Network (PACCMAN)", "Upmc Remap-Covid Investigators Remap-Cap Grp", "World Health Organization",
  ]) {
    assert.deepEqual(splitName(group), { family: group, given: "" }, group);
    assert.equal(surnameFirst(group), group);
  }
  for (const [person, familyName] of [
    ["Anna Studyvin", "Studyvin"], ["Jan in 't Veld", "Veld"], ["Phan The Duy", "Duy"], ["Phuong The Nguyen", "Nguyen"],
    ["Marie Curie", "Curie"], ["Teamrat A. Ghezzehei", "Ghezzehei"], ["Mark Networkson", "Networkson"],
  ]) {
    assert.equal(family(person), familyName, person);
  }
});

test("RIS gets the family name first and the suffix last", () => {
  assert.equal(surnameFirst("Heather Piwowar"), "Piwowar, Heather");
  assert.equal(surnameFirst("Groth P"), "Groth, P");
  assert.equal(surnameFirst("Martin Luther King Jr."), "King, Martin Luther, Jr.");
  assert.equal(surnameFirst("Jack, Jr., Clifford R."), "Jack, Clifford R., Jr.");
  assert.equal(surnameFirst("Plato"), "Plato");
});

test("BibTeX gets the suffix in the middle, a group in braces and its own word for et al.", () => {
  assert.equal(bibtexName("Heather Piwowar", plain), "Piwowar, Heather");
  assert.equal(bibtexName("Martin Luther King Jr.", plain), "King, Jr., Martin Luther");
  assert.equal(bibtexName("The RESPOND Study Group", plain), "{The RESPOND Study Group}");
  assert.equal(bibtexName("Smith & Jones Consortium", text => text.replace(/&/g, "\\&")), "{Smith \\& Jones Consortium}");
  assert.equal(bibtexName("Plato", plain), "Plato", "one word needs no braces");
  assert.equal(bibtexName("et al.", plain), "others");
  assert.ok(isEtAl("Et al") && !isEtAl("Etal Smith"));
});

test("ERIC's marks after a name are read as a role and taken off", () => {
  for (const [listed, name] of [
    ["Banta, Trudy W., Ed.", "Banta, Trudy W."], ["ELDER, JOSEPH W., ED.", "ELDER, JOSEPH W."], ["Evraiff, Lois, Comp.", "Evraiff, Lois"],
    ["Mafalda Carmo Ed.", "Mafalda Carmo"], ["Kibbee, Douglas A. Ed.", "Kibbee, Douglas A."], ["Gibson, Guadalupe, Ed.,", "Gibson, Guadalupe"],
    ["Rebekah Hutton, Editor", "Rebekah Hutton"], ["Mahmoud M. S. Abdallah, Compiler", "Mahmoud M. S. Abdallah"],
    ["Rutherford, Robert B., Jr., Ed.", "Rutherford, Robert B., Jr."], ["Robbins, Ed., Ed.", "Robbins, Ed."],
  ]) assert.deepEqual(readContributor(listed), { name, role: "editor" }, listed);
  // A contributor or rapporteur goes with the authors, without the mark
  assert.deepEqual(readContributor("Stephen May, Contributor"), { name: "Stephen May", role: "author" });
  assert.deepEqual(readContributor("Committee on Law and Justice, Contributor"), { name: "Committee on Law and Justice", role: "author" });
  assert.deepEqual(readContributor("Jennifer Saunders, Rapporteur"), { name: "Jennifer Saunders", role: "author" });
  // People called Ed, and names with no mark
  for (const person of ["Harris, Ed", "Ed Brockenbrough", "Van Dyke, Ed", "Garcia, Antero", "Antero Garcia", "Edwards, Comp"]) {
    assert.deepEqual(readContributor(person), { name: person, role: "author" }, person);
  }
  assert.equal(surnameFirst(readContributor("Sloane, Howard N., Jr., Ed.").name), "Sloane, Howard N., Jr.");
});

test("a record's people are sorted into authors and editors, and \"And Others\" is not a person", () => {
  assert.deepEqual(contributors(["Smith, Ann", "Lee Jones", "And Others"]), { authors: ["Smith, Ann", "Lee Jones"], editors: [], others: true });
  assert.deepEqual(contributors(["Banta, Trudy W., Ed.", "AND OTHERS"]), { authors: [], editors: ["Banta, Trudy W."], others: true });
  assert.deepEqual(contributors(["Christine E. Sleeter", "Stephen May, Contributor", "Clara Pracana Ed."]), {
    authors: ["Christine E. Sleeter", "Stephen May"], editors: ["Clara Pracana"], others: false,
  });
  assert.deepEqual(contributors([]), { authors: [], editors: [], others: false });
  assert.ok(isEtAl("and others") && isEtAl("And Others.") && !isEtAl("Anders Others"));
});
