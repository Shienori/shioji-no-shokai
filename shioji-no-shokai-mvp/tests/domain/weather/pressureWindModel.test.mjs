// 気圧系の風モデル：風向が面と時間で揃うこと、予報が発表時刻・期間・誤差の決まりどおりであること。
import assert from 'node:assert/strict';
import { runSuite } from '../../helpers/windForecastTestUtils.mjs';

await runSuite('pressure wind model', async ({ load, check }) => {
  const p=await load('/src/domain/weather/pressureSystems.ts');
  const t=await load('/src/domain/weather/windTimeline.ts');
  const f=await load('/src/domain/weather/windForecast.ts');
  const {angularDifferenceDeg}=await load('/src/domain/weather/windForecastAccuracy.ts');
  const {hexMap}=await load('/src/data/map/hexMap.ts');
  const sea=hexMap.filter(h=>h.kind==='sea');
  const byKey=new Map(sea.map(h=>[`${h.q},${h.r}`,h]));
  const base=Date.parse('2026-11-02T00:00:00Z');
  const S=t.WIND_SLOT_MS;

  check('deterministic: same time gives the same systems and winds', () => {
    assert.deepEqual(p.getSystemsAt(1234.5),p.getSystemsAt(1234.5));
    assert.deepEqual(t.getWindAt(sea[0].id,base),t.getWindAt(sea[0].id,base));
    assert.deepEqual(p.getPressureTrack('low',7),p.getPressureTrack('low',7));
  });
  check('there are always pressure systems, lows rotate counterclockwise', () => {
    for(let h=0;h<2000;h+=37) assert.ok(p.getSystemsAt(h).length>=1);
    const low={...p.getPressureTrack('low',0),eastNm:0,northNm:0,strength:1,centerHpa:-12};
    // 低気圧の南側では西風（東向き）、北側では東風（西向き）になる（反時計回り）。
    const south=p.synopticWindVector([low],0,{east:0,north:-low.radiusNm});
    const north=p.synopticWindVector([low],0,{east:0,north:low.radiusNm});
    assert.ok(south.east>5); assert.ok(north.east<-5);
  });
  check('wind direction is coherent between neighbours and consecutive slots', () => {
    let agreeS=0,nS=0,agreeT=0,nT=0;
    for(const h of sea) for(let k=0;k<120;k+=7){
      const a=t.getWindAt(h.id,base+k*S).wind,b=t.getWindAt(h.id,base+(k+1)*S).wind;
      if(a.fromDeg!==null&&b.fromDeg!==null){nT++;if(angularDifferenceDeg(a.fromDeg,b.fromDeg)<=45)agreeT++;}
      const n=byKey.get(`${h.q+1},${h.r}`);if(!n)continue;const c=t.getWindAt(n.id,base+k*S).wind;
      if(a.fromDeg!==null&&c.fromDeg!==null){nS++;if(angularDifferenceDeg(a.fromDeg,c.fromDeg)<=45)agreeS++;}
    }
    assert.ok(agreeS/nS>0.9,`neighbour agreement ${agreeS/nS}`);
    assert.ok(agreeT/nT>0.9,`slot agreement ${agreeT/nT}`);
  });
  check('forecast issues every 2 real hours and covers at least one game day ahead', () => {
    const issue=f.getWindForecastIssueTime(base+1);
    assert.equal(issue,base);
    assert.equal(f.getWindForecastIssueTime(base+7199999),base);
    assert.equal(f.getWindForecastIssueTime(base+7200000),base+7200000);
    assert.equal(f.WIND_FORECAST_HORIZON_MS,6*3600000);
    assert.equal(f.getWindForecastTimeline(sea[0].id,issue).length,18);
    assert.throws(()=>f.getWindForecastAt(sea[0].id,issue+f.WIND_FORECAST_HORIZON_MS,issue));
    assert.throws(()=>f.getWindForecastAt(sea[0].id,issue,issue+1));
  });
  check('forecast is exact at issue time and its error grows with lead time', () => {
    const issueH=p.realToGameHours(base);
    assert.deepEqual(p.forecastSystemsAt(issueH,issueH),p.getSystemsAt(issueH));
    let early=0,late=0,n=0;
    for(let d=0;d<40;d++){
      const iss=base+d*7200000, issH=p.realToGameHours(iss);
      for(const [lead,acc] of [[2,v=>early+=v],[24,v=>late+=v]]){
        const actual=p.getSystemsAt(issH+lead), fc=p.forecastSystemsAt(issH+lead,issH);
        for(const a of actual){const b=fc.find(x=>x.kind===a.kind&&x.index===a.index);if(b)acc(Math.hypot(a.eastNm-b.eastNm,a.northNm-b.northNm));}
      }
      n++;
    }
    assert.ok(late>early*3,`late ${late} early ${early}`);
  });
  check('weather categories follow pressure and wind', () => {
    assert.equal(p.classifyWeather(3,4),'clear');
    assert.equal(p.classifyWeather(-6,4),'cloudy');
    assert.equal(p.classifyWeather(-11,4),'rain');
    assert.equal(p.classifyWeather(-3,14),'storm');
  });
});
