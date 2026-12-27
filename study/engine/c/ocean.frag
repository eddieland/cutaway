// The slab uses the original light palette, foam mask, ripples and reflection model.
precision highp float;
uniform sampler2D ripples;
uniform vec3 eye, zenith, high, middle, middleSun, low, lowSun, cloud, cloudSun, sun, sunAt, shade, lit, foam, air;
uniform float seconds, exposure;
varying vec3 where;
#ifndef SKY
varying vec3 perpendicular, glow;
varying vec4 facts, deep, jade;
varying vec2 more;
#endif

vec3 sky(vec3 dir) {
    float y = max(dir.y,0.), s = max(dot(dir,normalize(sunAt)),0.);
    vec3 top = mix(high,zenith,smoothstep(.2,.9,y));
    vec3 skyLight = mix(middle,middleSun,pow(s,3.));
    vec3 bottom = mix(low,lowSun,s*s);
    vec3 openSky = mix(bottom,mix(skyLight,top,smoothstep(.1,.55,y)),smoothstep(0.,.2,y));
    vec2 uv = dir.xz/(y+.09)*vec2(.05,.13)+vec2(seconds*.0022,0.);
    float noiseA = texture2D(ripples,uv).a*.65+texture2D(ripples,uv*2.7+.3).a*.35;
    float cover = smoothstep(.44,.62,noiseA+air.x)*smoothstep(.015,.12,y);
    vec3 rim = mix(cloud,cloudSun,pow(s,5.)*(1.-smoothstep(.5,.75,noiseA)));
    float disc = smoothstep(.9992,.9996,s)*34.*foam.z;
    return mix(openSky,rim,cover*.8)+sun*(disc+2.2*pow(s,90.)+9.*pow(s,900.))*(1.-cover*.6);
}

// Fitted ACES curve and display transform. Matrix columns are in linear sRGB order.
vec3 display(vec3 color) {
    vec3 v = mat3(.59719,.076,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*color*exposure/.6;
    v = (v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);
    v = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v;
    v = clamp(v,0.,1.);
    return mix(12.92*v,1.055*pow(v,vec3(1./2.4))-.055,step(vec3(.0031308),v));
}

void main() {
    vec3 look = normalize(where-eye);
#ifdef SKY
    gl_FragColor = vec4(display(sky(look)),1.);
#else
    float d = length(where-eye), h = facts.z, flow = facts.w-seconds*24.;
    float churn = facts.x*smoothstep(-95.,-8.,facts.w);
    vec3 base = normalize(perpendicular)*-sign(dot(perpendicular,look));
    vec4 a = texture2D(ripples,vec2(where.x/17.,flow/23.));
    vec4 b = texture2D(ripples,vec2(where.x/61.+.37,flow/97.));
    vec4 c = texture2D(ripples,vec2(where.x/260.+.7,flow/410.));
    vec4 f = texture2D(ripples,vec2(where.x/5.3,flow/8.1));
    vec2 slope = (a.xy-.5)*(1.-smoothstep(30.,420.,d))*.42 + (b.xy-.5)*(1.-smoothstep(200.,1500.,d))*.6
        + (c.xy-.5)*.35 + (f.xy-.5)*(1.-smoothstep(8.,90.,d))*.3;
    vec3 right = vec3(1.,0.,0.);
    vec3 n = normalize(base+right*slope.x+normalize(cross(right,base))*slope.y);
    float fresnel = .025+.93*pow(1.-clamp(-dot(n,look),0.,1.),5.);
    vec3 refl = reflect(look,n);
    vec3 mirror = sky(normalize(vec3(refl.x,max(refl.y,.015),refl.z)));
    float face = smoothstep(-.02,.05,h)*(1.-smoothstep(1.02,1.12,h));
    float left = 1.-clamp(h,0.,1.);
    float thick = mix(left*1.5,left*1.02-.1,smoothstep(100.,170.,more.y));
    float closeUp = 1.-smoothstep(12.,130.,d);
    float veins = a.a*.9+b.a*1.1+c.a*.8+f.a*closeUp*.5-1.02;
    float through = min(exp(max(thick,.06)*-3.7+veins*1.5),1.)*face;
    float against = .36+.75*pow(max(dot(look,normalize(sunAt)),0.),3.);
    vec3 hue = jade.xyz*(.27+smoothstep(.12,.6,through)*1.15);
    vec3 bright = mix(hue,glow,smoothstep(.5,.95,through*(against*.45+.6)))*through*against;
    vec3 body = deep.xyz*(smoothstep(0.,.7,h)*face*.8+.4)+bright*1.25;
    float web = texture2D(ripples,vec2(where.x/29.,flow/64.)).z*.62
        + texture2D(ripples,vec2(where.x/9.5,flow/24.)).z*.5;
    float edge = smoothstep(.84,1.,h)*(1.-smoothstep(1.,1.3,h));
    float amount = (edge*jade.w*.5+(1.-smoothstep(-50.,110.,facts.y))*.26*face+churn*.9
        + face*deep.w*.33*c.a+(1.-smoothstep(0.,.12,abs(h)))*.16+(1.-face)*.12)*(.2+.8*smoothstep(6.,30.,more.x));
    float mask = max(smoothstep(1.-amount,1.34-amount,web+.2)*(1.-smoothstep(500.,1500.,d)*.6),
        smoothstep(.52,.8,f.z+web*.35)*closeUp*face*min(deep.w,1.)*.8);
    vec3 white = shade*(clamp(h,0.,1.)*.75+.55)+lit*(max(dot(n,normalize(sunAt)),0.)*.9*(1.-face*.8)
        +.21*churn*web)+bright*.7;
    vec3 water = mix(mix(body,mirror,fresnel*(1.-mask)),white,mask);
    float haze = 1.-exp((-d/1500.-pow(d/2100.,2.))*air.y);
    vec3 fog = sky(normalize(vec3(look.x,max(look.y,.02),look.z)));
    gl_FragColor = vec4(display(mix(water,min(fog,vec3(2.4)),haze)),1.);
#endif
}
