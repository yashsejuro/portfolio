const INDEX = ["About", "Skills", "Keystone", "ClubEvents", "Hygenious", "Careerly", "Experience", "Education"];
document.getElementById("index").innerHTML = INDEX.map((title, i) =>
  `<u aria-hidden="true">0${i + 1}</u><a href="#${i === 2 ? "projects" : title.toLowerCase()}" data-go="${i}">${title}</a>`
).join("");
