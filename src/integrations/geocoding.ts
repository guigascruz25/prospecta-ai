import { z } from 'zod';
import { sqlite } from '../db';
import { normalizeText } from '../lib/domain';

const photon=z.object({features:z.array(z.object({geometry:z.object({coordinates:z.tuple([z.number(),z.number()])}),properties:z.object({city:z.string().optional(),state:z.string().optional(),name:z.string().optional(),street:z.string().optional(),housenumber:z.string().optional(),osm_key:z.string().optional(),osm_value:z.string().optional(),countrycode:z.string().optional()})}))});
const states:Record<string,string>={ac:'acre',al:'alagoas',ap:'amapa',am:'amazonas',ba:'bahia',ce:'ceara',df:'distrito federal',es:'espirito santo',go:'goias',ma:'maranhao',mt:'mato grosso',ms:'mato grosso do sul',mg:'minas gerais',pa:'para',pb:'paraiba',pr:'parana',pe:'pernambuco',pi:'piaui',rj:'rio de janeiro',rn:'rio grande do norte',rs:'rio grande do sul',ro:'rondonia',rr:'roraima',sc:'santa catarina',sp:'sao paulo',se:'sergipe',to:'tocantins'};
export function splitRegion(geography:string) {
  const [city='',rest='']=geography.split(/,|\s[-/]\s|\/(?=[A-Za-z]{2}\s*$)/).map(part=>part.trim());
  const state=normalizeText(rest);
  return {city,state:states[state]||(Object.values(states).includes(state)?state:'')};
}
export type MapLocation={latitude:number;longitude:number;note:string};
export function locationFromResult(input:unknown,address:string,city:string,state=''):MapLocation|null {
  const result=photon.parse(input);
  const cleanStreet=(value:string)=>normalizeText(value).replace(/^(rua|r\.?|avenida|av\.?|praca|travessa|rodovia)\s+/,'').split(/,|\d/)[0].trim();
  const street=cleanStreet(address);
  for(const item of result.features) {
    const props=item.properties;
    const [longitude,latitude]=item.geometry.coordinates;
    if(normalizeText(props.city || '')!==normalizeText(city) || props.countrycode?.toUpperCase()!=='BR' || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude<-34 || latitude>5.5 || longitude<-74.1 || longitude>-34 || state&&props.state&&normalizeText(props.state)!==state || props.osm_key==='place') continue;
    const foundStreet=cleanStreet(props.street || props.name || '');
    if(street.length<4 || !foundStreet.includes(street) && !street.includes(foundStreet) || !foundStreet) continue;
    return {latitude,longitude,note:props.housenumber?'Ponto aproximado do endereço encontrado em OpenStreetMap/Photon.':'Ponto aproximado da rua; número não confirmado pelo mapa.'};
  }
  return null;
}
let lastRequest=0;
export async function geocodeAddress(address:string,geography:string):Promise<MapLocation|null> {
  const {city,state}=splitRegion(geography);
  if(!address || !city) return null;
  const queryAddress=address.replace(/\bN[uú]mero\s*(\d+)/i,', $1').split(/ no Bairro| em frente| Estamos| e na esquina| CNPJ/i)[0];
  const query=`${queryAddress}, ${city}${state?`, ${state}`:''}, Brasil`;
  const cached=sqlite.prepare('SELECT result FROM geocode_cache WHERE query=?').get(query) as {result:string}|undefined;
  if(cached) return JSON.parse(cached.result) as MapLocation|null;
  try {
    const delay=Math.max(0,1100-(Date.now()-lastRequest));
    if(delay) await new Promise(resolve=>setTimeout(resolve,delay));
    lastRequest=Date.now();
    const params=new URLSearchParams({q:query,limit:'5'});
    const response=await fetch(`https://photon.komoot.io/api/?${params}`,{headers:{'User-Agent':'VendusLocal/0.3 (local business discovery; low volume)'},signal:AbortSignal.timeout(10000)});
    if(!response.ok) return null;
    const location=locationFromResult(await response.json(),address,city,state);
    sqlite.prepare('INSERT OR REPLACE INTO geocode_cache VALUES (?,?,?)').run(query,JSON.stringify(location),new Date().toISOString());
    return location;
  } catch {return null;}
}
