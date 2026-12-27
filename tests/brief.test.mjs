import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const Brief = runInNewContext(readFileSync(new URL('../portable/brief.js',import.meta.url),'utf8')+'\nBrief');
test('layout suggestions use the subject of the brief and abstain on unfamiliar requests',()=>{
  for (const [brief,category] of [
    ['A patisserie in Lewes with tea and wedding cakes','bakery'],
    ['Build a bakery called Golden Hour in Brighton with a menu and a booking button','bakery'],
    ['A jazz festival in Brooklyn','event'],
    ['A pizzeria called Napoli','restaurant'],
    ['A wedding photographer in Cornwall','portfolio'],
    ['A colourful ceramicist portfolio with a shop','portfolio'],
    ['An elegant roastery in Wales','cafe'],
    ['A florist called Nightshade','store'],
    ['Design a yoga studio called Luna','fitness'],
    ['Create a cabin retreat called Indigo','travel'],
    ['A hair salon with appointments','service'],
    ['A DJ press kit and gigs','music'],
    ['Calendar tool for remote teams','tech'],
    ['Welcome to the firefly observatory',undefined]
  ]) assert.equal(Brief.category(brief),category,brief);
});
test('natural introductions replace the sample but requests to edit do not start over',()=>{
  for(const request of ['Build a book club','Make a site for a dentist','Website for a studio','A florist called Luna']) {
    assert.ok(Brief.startsSite(request,false),request);
  }
  for(const request of ['Add my shop to this website','Change headline to Cafe','Make it orange','Update the website','Remove the title','Make the price £8','Set the site name to Fred']) {
    assert.equal(Brief.startsSite(request,true),false,request);
  }
  assert.ok(Brief.startsSite('Barber in Bath',true));
  assert.equal(Brief.startsSite('Barber in Bath',false),false);
});
