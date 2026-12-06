// Racing World - car catalogue (실제 브랜드 차량 200종+)
// 형식: 브랜드 | 모델 | 연식 | 마력(hp) | 무게(kg) | 구동(FWD/RWD/AWD) | 바디 | 엔진 | 가격(CR)
// 수치는 실제 차량을 참고한 근사치입니다.
const RAW = `
Abarth|595 Competizione|2019|180|1120|FWD|hatch|I4T|38000
Acura|NSX Type S|2022|600|1725|AWD|super|V6T|290000
Acura|Integra Type R|2001|195|1140|FWD|coupe|I4|42000
Alfa Romeo|Giulia Quadrifoglio|2020|510|1580|RWD|sedan|V6T|98000
Alfa Romeo|4C|2015|240|895|RWD|sports|I4T|72000
Alfa Romeo|33 Stradale|1968|230|700|RWD|classic|V8|1600000
Alpine|A110 S|2022|300|1110|RWD|sports|I4T|82000
Aston Martin|Valkyrie|2021|1160|1030|RWD|hyper|V12|3500000
Aston Martin|DBS Superleggera|2019|715|1693|RWD|super|V12T|330000
Aston Martin|Vantage|2019|503|1530|RWD|sports|V8T|150000
Aston Martin|DB5|1964|282|1468|RWD|classic|I6|1200000
Aston Martin|Vulcan|2016|820|1350|RWD|hyper|V12|2800000
Audi|R8 V10 Performance|2021|612|1590|AWD|super|V10|220000
Audi|RS 6 Avant|2021|591|2075|AWD|wagon|V8T|130000
Audi|RS 3 Sportback|2022|401|1570|AWD|hatch|I5T|68000
Audi|TT RS|2019|394|1450|AWD|coupe|I5T|72000
Audi|Sport Quattro|1984|302|1300|AWD|rally|I5T|450000
Audi|RS e-tron GT|2022|637|2347|AWD|sedan|EV|150000
Audi|RS Q8|2021|591|2315|AWD|suv|V8T|125000
BAC|Mono|2019|332|570|RWD|track|I4|240000
Bentley|Continental GT Speed|2022|650|2273|AWD|coupe|W12T|280000
Bentley|Bentayga Speed|2021|626|2475|AWD|suv|W12T|250000
BMW|M3 Competition (G80)|2021|503|1730|RWD|sedan|I6T|85000
BMW|M4 CSL|2023|543|1625|RWD|coupe|I6T|140000
BMW|M5 CS|2022|627|1825|AWD|sedan|V8T|145000
BMW|M2 CS|2020|444|1550|RWD|coupe|I6T|90000
BMW|M3 E30 Sport Evolution|1990|235|1200|RWD|classic|I4|180000
BMW|M3 E46 CSL|2003|355|1385|RWD|coupe|I6|160000
BMW|M1|1981|273|1300|RWD|classic|I6|700000
BMW|i8 Roadster|2019|369|1595|AWD|sports|I3T|120000
BMW|X5 M Competition|2021|617|2310|AWD|suv|V8T|120000
BMW|Z4 M40i|2020|382|1535|RWD|sports|I6T|65000
Bugatti|Chiron Super Sport|2022|1578|1995|AWD|hyper|W16T|3800000
Bugatti|Veyron 16.4|2005|987|1888|AWD|hyper|W16T|1800000
Bugatti|Divo|2019|1479|1960|AWD|hyper|W16T|5500000
Bugatti|EB110 SS|1992|603|1418|AWD|super|V12T|2200000
Bugatti|Bolide|2024|1825|1450|AWD|hyper|W16T|4500000
Buick|GNX|1987|276|1600|RWD|muscle|V6T|140000
Cadillac|CT5-V Blackwing|2022|668|1880|RWD|sedan|V8T|95000
Cadillac|Escalade-V|2023|682|2900|AWD|suv|V8T|150000
Chevrolet|Corvette Z06 (C8)|2023|670|1560|RWD|super|V8|115000
Chevrolet|Corvette Stingray (C8)|2020|495|1530|RWD|sports|V8|70000
Chevrolet|Camaro ZL1 1LE|2018|650|1750|RWD|muscle|V8T|78000
Chevrolet|Chevelle SS 454|1970|450|1700|RWD|muscle|V8|160000
Chevrolet|Corvette Stingray (C2)|1963|360|1400|RWD|classic|V8|240000
Chevrolet|Silverado ZR2|2022|420|2700|AWD|truck|V8|72000
Chevrolet|Camaro Z28|1969|290|1500|RWD|muscle|V8|140000
Dodge|Challenger SRT Demon|2018|840|1900|RWD|muscle|V8T|140000
Dodge|Viper ACR|2017|645|1520|RWD|super|V10|180000
Dodge|Charger R/T|1969|375|1700|RWD|muscle|V8|170000
Dodge|Charger SRT Hellcat|2021|797|2000|RWD|sedan|V8T|85000
Dodge|Ram TRX|2021|702|2900|AWD|truck|V8T|90000
Ferrari|SF90 Stradale|2020|986|1570|AWD|hyper|V8T|620000
Ferrari|LaFerrari|2013|950|1255|RWD|hyper|V12|3200000
Ferrari|F40|1987|471|1100|RWD|super|V8T|2600000
Ferrari|F50|1995|513|1230|RWD|super|V12|3800000
Ferrari|Enzo Ferrari|2002|651|1365|RWD|hyper|V12|3500000
Ferrari|488 Pista|2018|711|1385|RWD|super|V8T|420000
Ferrari|812 Competizione|2021|819|1487|RWD|super|V12|650000
Ferrari|296 GTB|2022|819|1470|RWD|super|V6T|340000
Ferrari|Roma|2020|612|1570|RWD|sports|V8T|230000
Ferrari|250 GTO|1962|300|880|RWD|classic|V12|9000000
Ferrari|Testarossa|1984|385|1506|RWD|classic|F12|260000
Ferrari|Purosangue|2023|715|2033|AWD|suv|V12|420000
Ferrari|Daytona SP3|2022|829|1485|RWD|hyper|V12|2200000
Fiat|500 Abarth|1968|38|470|RWD|classic|I2|30000
Ford|GT|2017|647|1385|RWD|super|V6T|500000
Ford|GT40 Mk II|1966|485|1000|RWD|classic|V8|5000000
Ford|Mustang Shelby GT500|2020|760|1900|RWD|muscle|V8T|85000
Ford|Mustang Boss 302|1969|290|1500|RWD|muscle|V8|120000
Ford|Mustang GT|2024|480|1750|RWD|muscle|V8|52000
Ford|F-150 Raptor R|2023|700|2700|AWD|truck|V8T|110000
Ford|Bronco Raptor|2022|418|2580|AWD|offroad|V6T|82000
Ford|Focus RS|2017|350|1530|AWD|hatch|I4T|45000
Ford|Escort RS Cosworth|1992|224|1275|AWD|rally|I4T|140000
Ford|Sierra RS500 Cosworth|1987|224|1240|RWD|classic|I4T|120000
Ford|Fiesta ST|2019|197|1185|FWD|hatch|I3T|28000
Genesis|G70 3.3T|2022|365|1750|AWD|sedan|V6T|52000
Genesis|GV80 3.5T|2022|375|2250|AWD|suv|V6T|68000
GMC|Hummer EV|2022|1000|4100|AWD|truck|EV|110000
Honda|NSX Type R|1992|276|1230|RWD|sports|V6|240000
Honda|Civic Type R (FL5)|2023|315|1430|FWD|hatch|I4T|48000
Honda|S2000 CR|2009|237|1250|RWD|sports|I4|62000
Honda|Integra Type R (DC2)|1998|197|1080|FWD|coupe|I4|55000
Honda|Civic Type R (EK9)|1997|182|1050|FWD|hatch|I4|45000
Honda|Civic Type R (FK8)|2018|306|1380|FWD|hatch|I4T|42000
Hyundai|Ioniq 5 N|2024|641|2200|AWD|hatch|EV|72000
Hyundai|Elantra N|2022|276|1450|FWD|sedan|I4T|36000
Hyundai|Veloster N|2019|275|1400|FWD|hatch|I4T|32000
Hyundai|i30 N|2021|276|1420|FWD|hatch|I4T|34000
Hyundai|Kona N|2022|276|1510|FWD|suv|I4T|36000
Hyundai|Pony|1975|80|880|RWD|classic|I4|25000
Infiniti|Q60 Red Sport 400|2019|400|1750|RWD|coupe|V6T|55000
Jaguar|F-Type R|2021|575|1820|AWD|sports|V8|110000
Jaguar|E-Type Series 1|1961|265|1230|RWD|classic|I6|300000
Jaguar|XJ220|1992|542|1470|RWD|super|V6T|600000
Jaguar|XE SV Project 8|2019|592|1745|AWD|sedan|V8|210000
Jeep|Grand Cherokee Trackhawk|2018|707|2450|AWD|suv|V8T|90000
Jeep|Wrangler Rubicon 392|2021|470|2300|AWD|offroad|V8|82000
Kia|Stinger GT|2020|365|1820|RWD|sedan|V6T|48000
Kia|EV6 GT|2023|576|2200|AWD|hatch|EV|62000
Kia|K5 GT|2021|290|1550|FWD|sedan|I4T|34000
Koenigsegg|Jesko Absolut|2022|1600|1390|RWD|hyper|V8T|3500000
Koenigsegg|Agera RS|2017|1341|1395|RWD|hyper|V8T|2800000
Koenigsegg|Regera|2016|1500|1590|RWD|hyper|V8T|2600000
Koenigsegg|CCX|2006|806|1280|RWD|hyper|V8T|1200000
Koenigsegg|Gemera|2024|1700|1850|AWD|hyper|I3T|2000000
Koenigsegg|One:1|2015|1341|1360|RWD|hyper|V8T|4000000
KTM|X-Bow GTX|2020|600|1048|RWD|track|I5T|320000
Lamborghini|Aventador SVJ|2019|759|1525|AWD|hyper|V12|520000
Lamborghini|Huracan STO|2021|631|1339|RWD|super|V10|330000
Lamborghini|Huracan Performante|2018|631|1382|AWD|super|V10|290000
Lamborghini|Revuelto|2024|1001|1772|AWD|hyper|V12|650000
Lamborghini|Countach LP5000 QV|1988|449|1490|RWD|classic|V12|650000
Lamborghini|Miura P400 SV|1971|380|1245|RWD|classic|V12|2500000
Lamborghini|Diablo SV|1997|510|1530|RWD|super|V12|400000
Lamborghini|Murcielago LP 670-4 SV|2010|661|1565|AWD|super|V12|550000
Lamborghini|Urus Performante|2023|657|2150|AWD|suv|V8T|270000
Lamborghini|Sian FKP 37|2020|808|1600|AWD|hyper|V12|3600000
Lamborghini|Sesto Elemento|2011|562|999|AWD|hyper|V10|2400000
Lancia|Delta HF Integrale Evo|1992|212|1340|AWD|rally|I4T|160000
Lancia|Stratos HF|1974|190|980|RWD|rally|V6|550000
Lancia|037 Stradale|1982|205|1170|RWD|rally|I4S|700000
Land Rover|Defender 110 V8|2022|518|2550|AWD|offroad|V8|110000
Land Rover|Range Rover Sport SVR|2019|575|2310|AWD|suv|V8|125000
Lexus|LFA|2010|553|1480|RWD|super|V10|900000
Lexus|RC F Track Edition|2020|472|1715|RWD|coupe|V8|95000
Lexus|IS F|2008|416|1700|RWD|sedan|V8|45000
Lexus|LC 500|2018|471|1960|RWD|coupe|V8|98000
Lotus|Evija|2021|1972|1680|AWD|hyper|EV|2200000
Lotus|Exige Cup 430|2018|430|1110|RWD|sports|V6S|130000
Lotus|Emira|2022|400|1405|RWD|sports|V6S|95000
Lotus|Elise Sport 220|2018|217|924|RWD|sports|I4S|62000
Lotus|Esprit V8|1996|350|1380|RWD|classic|V8T|90000
Lucid|Air Sapphire|2024|1234|2400|AWD|sedan|EV|260000
Maserati|MC20|2021|621|1475|RWD|super|V6T|230000
Maserati|MC12|2004|621|1335|RWD|hyper|V12|3000000
Maserati|GranTurismo Trofeo|2023|542|1795|AWD|coupe|V6T|180000
Mazda|RX-7 Spirit R (FD)|2002|276|1280|RWD|sports|R2T|110000
Mazda|MX-5 Miata (ND)|2019|181|1060|RWD|sports|I4|32000
Mazda|MX-5 Miata (NA)|1990|116|940|RWD|classic|I4|18000
Mazda|RX-8 R3|2011|232|1310|RWD|coupe|R2|30000
Mazda|787B|1991|700|830|RWD|track|R4|4500000
Mazda|Mazdaspeed3|2010|263|1440|FWD|hatch|I4T|22000
McLaren|P1|2013|903|1490|RWD|hyper|V8T|1800000
McLaren|Senna|2018|789|1198|RWD|hyper|V8T|1300000
McLaren|F1|1993|618|1138|RWD|hyper|V12|20000000
McLaren|720S|2017|710|1419|RWD|super|V8T|310000
McLaren|765LT|2020|755|1339|RWD|super|V8T|420000
McLaren|Speedtail|2020|1055|1430|RWD|hyper|V8T|2500000
McLaren|Artura|2022|671|1498|RWD|super|V6T|240000
McLaren|Elva|2021|804|1269|RWD|hyper|V8T|1700000
Mercedes-AMG|ONE|2023|1049|1695|AWD|hyper|V6T|2900000
Mercedes-AMG|GT Black Series|2021|720|1520|RWD|super|V8T|380000
Mercedes-AMG|C 63 S Coupe|2019|503|1800|RWD|coupe|V8T|85000
Mercedes-AMG|E 63 S 4MATIC+|2021|603|2000|AWD|sedan|V8T|115000
Mercedes-AMG|G 63|2019|577|2560|AWD|offroad|V8T|165000
Mercedes-AMG|SLS AMG|2011|563|1620|RWD|super|V8|240000
Mercedes-Benz|300 SL Gullwing|1954|240|1295|RWD|classic|I6|1800000
Mercedes-Benz|SLR McLaren|2005|617|1768|RWD|super|V8S|500000
Mercedes-Benz|190E 2.5-16 Evo II|1990|232|1340|RWD|classic|I4|220000
Mercedes-Benz|CLK GTR|1998|604|1440|RWD|hyper|V12|9000000
Mini|John Cooper Works GP|2020|302|1255|FWD|hatch|I4T|48000
Mini|Cooper S|1965|76|650|FWD|classic|I4|35000
Mitsubishi|Lancer Evolution IX MR|2006|286|1400|AWD|sedan|I4T|60000
Mitsubishi|Lancer Evolution X FQ-400|2009|403|1560|AWD|sedan|I4T|65000
Mitsubishi|Lancer Evolution VI TME|2000|276|1365|AWD|rally|I4T|70000
Mitsubishi|3000GT VR-4|1997|320|1740|AWD|coupe|V6T|35000
Morgan|Plus Four|2020|255|1013|RWD|classic|I4T|90000
Nissan|GT-R Nismo (R35)|2020|600|1725|AWD|super|V6T|220000
Nissan|Skyline GT-R V-Spec II (R34)|2002|276|1560|AWD|coupe|I6T|300000
Nissan|Skyline GT-R (R32)|1993|276|1430|AWD|coupe|I6T|90000
Nissan|Skyline 2000GT-R (KPGC10)|1971|160|1100|RWD|classic|I6|280000
Nissan|Silvia Spec-R (S15)|2000|247|1240|RWD|coupe|I4T|55000
Nissan|180SX Type X|1997|202|1230|RWD|coupe|I4T|32000
Nissan|Fairlady Z (Z34)|2023|400|1600|RWD|sports|V6T|55000
Nissan|Fairlady Z 432|1969|160|1040|RWD|classic|I6|200000
Nissan|350Z|2003|287|1450|RWD|sports|V6|22000
Nissan|Patrol Nismo|2021|428|2700|AWD|offroad|V8|90000
Pagani|Huayra BC|2017|789|1218|RWD|hyper|V12T|3200000
Pagani|Zonda Cinque|2009|669|1210|RWD|hyper|V12|5000000
Pagani|Utopia|2023|852|1280|RWD|hyper|V12T|3800000
Plymouth|Hemi Cuda|1970|425|1650|RWD|muscle|V8|350000
Plymouth|Superbird|1970|425|1700|RWD|muscle|V8|300000
Polestar|Polestar 1|2020|600|2350|AWD|coupe|EV|160000
Pontiac|GTO Judge|1969|366|1600|RWD|muscle|V8|130000
Pontiac|Firebird Trans Am|1977|200|1700|RWD|muscle|V8|70000
Porsche|911 GT3 RS (992)|2023|518|1450|RWD|super|F6|260000
Porsche|911 Turbo S (992)|2021|641|1640|AWD|super|F6T|230000
Porsche|911 GT2 RS (991)|2018|690|1470|RWD|super|F6T|380000
Porsche|918 Spyder|2015|875|1675|AWD|hyper|V8|1800000
Porsche|Carrera GT|2004|603|1380|RWD|hyper|V10|1500000
Porsche|959|1987|444|1450|AWD|super|F6T|1600000
Porsche|911 Carrera RS 2.7|1973|207|975|RWD|classic|F6|650000
Porsche|911 Turbo (930)|1982|296|1300|RWD|classic|F6T|180000
Porsche|Taycan Turbo S|2022|750|2300|AWD|sedan|EV|190000
Porsche|718 Cayman GT4 RS|2022|493|1415|RWD|sports|F6|160000
Porsche|Cayenne Turbo GT|2022|631|2220|AWD|suv|V8T|185000
Porsche|944 Turbo|1986|217|1350|RWD|classic|I4T|45000
Porsche|Macan GTS|2022|434|1950|AWD|suv|V6T|85000
RAM|1500 Rebel|2020|395|2600|AWD|truck|V8|55000
Renault|Megane R.S. Trophy-R|2019|300|1300|FWD|hatch|I4T|60000
Renault|5 Turbo|1980|160|970|RWD|rally|I4T|160000
Renault|Clio V6|2003|251|1400|RWD|hatch|V6|70000
Rimac|Nevera|2022|1914|2300|AWD|hyper|EV|2400000
Rolls-Royce|Cullinan|2019|563|2660|AWD|suv|V12T|380000
Rolls-Royce|Wraith|2014|624|2360|RWD|coupe|V12T|330000
Saleen|S7 Twin Turbo|2005|750|1338|RWD|hyper|V8T|900000
SSC|Tuatara|2021|1750|1247|RWD|hyper|V8T|2100000
Subaru|WRX STI|2019|310|1550|AWD|sedan|F4T|42000
Subaru|Impreza 22B STI|1998|276|1270|AWD|rally|F4T|320000
Subaru|BRZ tS|2024|228|1280|RWD|sports|F4|38000
Subaru|Impreza WRX STI (GDB)|2004|300|1470|AWD|sedan|F4T|48000
Tesla|Model S Plaid|2021|1020|2160|AWD|sedan|EV|120000
Tesla|Model 3 Performance|2021|450|1850|AWD|sedan|EV|58000
Tesla|Roadster|2008|288|1300|RWD|sports|EV|90000
Tesla|Cybertruck Cyberbeast|2024|845|3100|AWD|truck|EV|100000
Toyota|GR Supra 3.0|2020|382|1540|RWD|sports|I6T|58000
Toyota|Supra RZ (A80)|1998|320|1490|RWD|sports|I6T|140000
Toyota|GR Yaris|2021|268|1280|AWD|hatch|I3T|42000
Toyota|GR86|2022|228|1270|RWD|sports|F4|32000
Toyota|Sprinter Trueno GT-Apex (AE86)|1985|128|940|RWD|classic|I4|60000
Toyota|2000GT|1967|150|1120|RWD|classic|I6|1100000
Toyota|Celica GT-Four ST205|1994|252|1400|AWD|rally|I4T|60000
Toyota|Land Cruiser 300|2022|409|2550|AWD|offroad|V6T|90000
Toyota|Chaser Tourer V (JZX100)|1998|276|1490|RWD|sedan|I6T|40000
Toyota|GR Corolla Morizo|2023|300|1470|AWD|hatch|I3T|55000
Toyota|Tacoma TRD Pro|2024|326|2200|AWD|truck|I4T|52000
TVR|Sagaris|2005|406|1078|RWD|sports|I6|85000
TVR|Griffith|2023|500|1250|RWD|sports|V8|130000
Volkswagen|Golf R (Mk8)|2022|315|1550|AWD|hatch|I4T|46000
Volkswagen|Golf GTI (Mk1)|1983|110|840|FWD|classic|I4|28000
Volkswagen|Beetle|1963|40|780|RWD|classic|F4|18000
Volkswagen|Scirocco R|2014|276|1430|FWD|coupe|I4T|30000
Volkswagen|ID.R|2019|670|1100|AWD|track|EV|3000000
Volvo|850 R Estate|1996|250|1530|FWD|wagon|I5T|30000
Volvo|XC90 Recharge|2021|455|2300|AWD|suv|I4T|72000
Volvo|240 Turbo|1983|155|1350|RWD|classic|I4T|20000
Zenvo|TSR-S|2019|1177|1495|RWD|hyper|V8T|1800000
De Tomaso|Pantera GTS|1972|330|1420|RWD|classic|V8|260000
De Tomaso|P72|2020|700|1200|RWD|hyper|V8S|1200000
Hennessey|Venom F5|2021|1817|1360|RWD|hyper|V8T|2600000
Czinger|21C|2023|1250|1250|AWD|hyper|V8T|2300000
Ariel|Atom 4|2019|320|595|RWD|track|I4T|90000
Caterham|Seven 620R|2016|310|610|RWD|track|I4S|90000
Radical|SR3 XXR|2023|232|680|RWD|track|I4|130000
Gordon Murray|T.50|2023|654|986|RWD|hyper|V12|3200000
Peugeot|205 GTI|1986|128|875|FWD|classic|I4|35000
Peugeot|205 T16|1985|200|1145|AWD|rally|I4T|700000
Citroen|DS3 WRC|2011|315|1200|AWD|rally|I4T|320000
Skoda|Octavia RS|2021|241|1450|FWD|wagon|I4T|36000
Cupra|Formentor VZ5|2022|385|1700|AWD|suv|I5T|58000
Hyundai|N Vision 74|2024|671|2000|RWD|super|EV|500000
Lamborghini|Temerario|2025|907|1690|AWD|super|V8T|360000
Ferrari|F80|2025|1184|1525|AWD|hyper|V6T|3900000
Porsche|911 Dakar|2023|473|1605|AWD|rally|F6T|240000
Ford|Mustang Mach-E GT|2021|480|2270|AWD|suv|EV|62000
Chevrolet|C10 Pickup|1966|200|1600|RWD|truck|V8|45000
Toyota|Hilux|2016|201|2100|AWD|truck|I4T|38000
Lexus|LX 600|2022|409|2600|AWD|suv|V6T|105000
Nissan|Leaf Nismo RC|2018|322|1220|AWD|track|EV|180000
`;

// 엔진 타입 → 오디오 프로파일
export const ENGINE_PROFILES = {
  I2:  { cyl: 2, idle: 900, red: 6000, tone: 0.9, rough: 0.9, turbo: 0 },
  I3:  { cyl: 3, idle: 850, red: 6800, tone: 0.95, rough: 0.6, turbo: 0 },
  I3T: { cyl: 3, idle: 850, red: 6800, tone: 0.95, rough: 0.55, turbo: 0.6 },
  I4:  { cyl: 4, idle: 850, red: 8000, tone: 1.1, rough: 0.35, turbo: 0 },
  I4T: { cyl: 4, idle: 800, red: 7000, tone: 1.0, rough: 0.4, turbo: 0.8 },
  I4S: { cyl: 4, idle: 850, red: 7500, tone: 1.1, rough: 0.35, turbo: 0, super: 0.6 },
  I5T: { cyl: 5, idle: 800, red: 7000, tone: 1.0, rough: 0.55, turbo: 0.7 },
  I6:  { cyl: 6, idle: 750, red: 7800, tone: 1.15, rough: 0.2, turbo: 0 },
  I6T: { cyl: 6, idle: 750, red: 7200, tone: 1.05, rough: 0.25, turbo: 0.8 },
  V6:  { cyl: 6, idle: 750, red: 8000, tone: 1.05, rough: 0.35, turbo: 0 },
  V6T: { cyl: 6, idle: 750, red: 7500, tone: 1.0, rough: 0.35, turbo: 0.9 },
  V6S: { cyl: 6, idle: 800, red: 7200, tone: 1.0, rough: 0.35, turbo: 0, super: 0.7 },
  V8:  { cyl: 8, idle: 700, red: 7500, tone: 0.8, rough: 0.75, turbo: 0, crossplane: true },
  V8T: { cyl: 8, idle: 700, red: 7500, tone: 0.9, rough: 0.5, turbo: 0.7 },
  V8S: { cyl: 8, idle: 700, red: 7000, tone: 0.8, rough: 0.7, turbo: 0, super: 0.9 },
  V10: { cyl: 10, idle: 900, red: 8700, tone: 1.25, rough: 0.3, turbo: 0 },
  V12: { cyl: 12, idle: 900, red: 9000, tone: 1.35, rough: 0.15, turbo: 0 },
  V12T:{ cyl: 12, idle: 800, red: 7500, tone: 1.15, rough: 0.2, turbo: 0.6 },
  W12T:{ cyl: 12, idle: 700, red: 6500, tone: 0.95, rough: 0.3, turbo: 0.7 },
  W16T:{ cyl: 16, idle: 750, red: 7000, tone: 0.9, rough: 0.25, turbo: 1.0 },
  F4:  { cyl: 4, idle: 800, red: 7500, tone: 0.85, rough: 0.8, turbo: 0, boxer: true },
  F4T: { cyl: 4, idle: 800, red: 7000, tone: 0.8, rough: 0.9, turbo: 0.8, boxer: true },
  F6:  { cyl: 6, idle: 850, red: 9000, tone: 1.2, rough: 0.35, turbo: 0, boxer: true },
  F6T: { cyl: 6, idle: 800, red: 7200, tone: 1.0, rough: 0.4, turbo: 0.8, boxer: true },
  F12: { cyl: 12, idle: 800, red: 6800, tone: 1.1, rough: 0.25, turbo: 0, boxer: true },
  R2:  { cyl: 4, idle: 900, red: 9000, tone: 1.4, rough: 0.5, turbo: 0, rotary: true },
  R2T: { cyl: 4, idle: 900, red: 8000, tone: 1.3, rough: 0.55, turbo: 0.8, rotary: true },
  R4:  { cyl: 8, idle: 1200, red: 9500, tone: 1.6, rough: 0.5, turbo: 0, rotary: true },
  EV:  { cyl: 0, idle: 0, red: 16000, tone: 1, rough: 0, turbo: 0, electric: true },
};

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const BODY_DEFAULTS = {
  hatch: { len: 4.1, wid: 1.8, hei: 1.45 }, sedan: { len: 4.75, wid: 1.87, hei: 1.43 },
  coupe: { len: 4.55, wid: 1.85, hei: 1.36 }, sports: { len: 4.3, wid: 1.85, hei: 1.28 },
  super: { len: 4.55, wid: 1.98, hei: 1.18 }, hyper: { len: 4.6, wid: 2.03, hei: 1.12 },
  suv: { len: 4.95, wid: 2.0, hei: 1.72 }, truck: { len: 5.6, wid: 2.05, hei: 1.95 },
  offroad: { len: 4.8, wid: 2.0, hei: 1.9 }, wagon: { len: 4.95, wid: 1.9, hei: 1.47 },
  muscle: { len: 4.9, wid: 1.95, hei: 1.35 }, classic: { len: 4.2, wid: 1.72, hei: 1.25 },
  rally: { len: 4.2, wid: 1.8, hei: 1.4 }, track: { len: 3.9, wid: 1.85, hei: 1.1 },
};

const DEFAULT_COLORS = ['#c0121c', '#f2f2f2', '#111111', '#1d4fd8', '#f5c400', '#2e8b57', '#ff6a00',
  '#8a8f98', '#6a0dad', '#00a6d6', '#b5a642', '#7a1020', '#2b2f36', '#d6d6d6', '#ff2d78'];

export const CARS = RAW.trim().split('\n').map((line, i) => {
  const [brand, model, year, hp, kg, drive, body, engine, price] = line.split('|');
  const id = (brand + '_' + model + '_' + year).toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const h = hash(id);
  const dims = BODY_DEFAULTS[body] || BODY_DEFAULTS.coupe;
  return {
    id, idx: i, brand, model, year: +year, hp: +hp, kg: +kg, drive, body, engine, price: +price,
    name: `${year} ${brand} ${model}`,
    len: +(dims.len + ((h % 100) / 100 - 0.5) * 0.3).toFixed(2),
    wid: dims.wid, hei: +(dims.hei + (((h >> 8) % 100) / 100 - 0.5) * 0.06).toFixed(2),
    color: DEFAULT_COLORS[(h >> 3) % DEFAULT_COLORS.length],
    seed: h,
  };
});

export const CAR_BY_ID = Object.fromEntries(CARS.map(c => [c.id, c]));
export const BRANDS = [...new Set(CARS.map(c => c.brand))].sort();
