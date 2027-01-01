[out:json][timeout:120][bbox:12.9640,77.5860,12.9860,77.6130];
(way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)(_link)?$"];way[building];relation[building];way[leisure~"^(park|garden|pitch|stadium)$"];relation[leisure=park];way[natural=water];relation[natural=water];way[railway=subway];node[railway=station];way[highway=service][name];node[highway=traffic_signals];node[natural=tree];way[landuse~"^(military|grass|recreation_ground)$"];);
out geom;
