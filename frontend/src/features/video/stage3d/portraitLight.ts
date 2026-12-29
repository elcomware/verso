// Intrinsic surface coordinates keep detail on the actual features through a turn.
import {materials} from './geometry.ts'

export const portraitLight=`
float spot(vec2 p,vec2 centre,vec2 radii){
  vec2 a=(p-centre)/radii;
  return exp(-dot(a,a));
}
float fleck(vec3 p){
  vec3 h=fract(p*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yxz+33.33);
  return fract((h.x+h.y)*h.z)-.5;
}
// Smooth speckles in rest space, without a changing random seed.
float grain(vec3 q){
  vec3 p=floor(q),t=fract(q);
  t=t*t*(3.-2.*t);
  return mix(mix(mix(fleck(p),fleck(p+vec3(1,0,0)),t.x),
                 mix(fleck(p+vec3(0,1,0)),fleck(p+vec3(1,1,0)),t.x),t.y),
             mix(mix(fleck(p+vec3(0,0,1)),fleck(p+vec3(1,0,1)),t.x),
                 mix(fleck(p+vec3(0,1,1)),fleck(p+vec3(1,1,1)),t.x),t.y),t.z);
}
vec3 characterLight(vec3 n,vec3 v,vec3 p,vec4 pigment,int style){
  const int FACE=${materials.indexOf('face')},BEARD=${materials.indexOf('beard')},
    FRAMED_FACE=${materials.indexOf('framedFace')},FRAMED_BEARD=${materials.indexOf('framedBeard')},
    SKIN=${materials.indexOf('skin')},IRIS=${materials.indexOf('iris')},HAIR=${materials.indexOf('hair')},
    KNIT=${materials.indexOf('knit')},WOOL=${materials.indexOf('wool')},LEATHER=${materials.indexOf('leather')},
    TROUSERS=${materials.indexOf('trousers')},SLEEVE=${materials.indexOf('sleeve')};
  int mat=int(max(0.,pigment.a-4.)*.5);
  bool glasses=mat==FRAMED_FACE||mat==FRAMED_BEARD;
  bool face=mat==FACE||mat==BEARD||glasses;
  bool skin=face||mat==SKIN;
  bool fabric=mat==WOOL||mat==KNIT||mat==TROUSERS||mat==SLEEVE;
  bool drawn=style==1;
  vec3 dye=pigment.rgb;
  vec3 key=normalize(vec3(-.70,.72,.81)),back=normalize(vec3(-.9,.64,-.65));
  float viewN=clamp(dot(n,v),0.,1.);
  float grazing=pow(1.-viewN,3.);
  float keyN=dot(key,n);
  float diff=smoothstep(-.56,1.12,keyN);
  float glint=clamp(dot(n,normalize(v+key)),0.,1.);
  float edge=max(0.,dot(n,back));
  float grainScale=max(length(dFdx(p)),length(dFdy(p)));
  float detail=1.-smoothstep(.0008,.0024,grainScale);
  float shine=.018,exponent=36.;
  float occlusion=1.;
  vec3 tint=vec3(1.);
  vec3 lightRim=drawn?vec3(1.,.68,.37):vec3(.76,.84,1.);
  if(face){
    vec2 m=vec2(abs(p.x),p.y)*1000.;
    float front=smoothstep(.005,.053,p.z);
    float socket=spot(m,vec2(36.,6.),vec2(28.,15.));
    float lid=spot(m,vec2(37.,9.),vec2(22.,6.));
    float cheek=spot(m,vec2(50.,-32.),vec2(22.,18.));
    float bridge=spot(m,vec2(13.,-24.),vec2(7.,23.));
    float nostril=spot(m,vec2(5.,-44.),vec2(14.,5.));
    float lip=spot(m,vec2(0.,-84.),vec2(20.,5.));
    float forehead=smoothstep(.042,.092,p.y+.32*abs(p.x));
    float jaw=1.-smoothstep(-.115,-.081,p.y);
    float ao=socket*.19+lid*.18+bridge*.09+nostril*.32+lip*.17+forehead*.27+jaw*.12;
    if(glasses){
      float frame=abs(length((m-vec2(38.,-2.))/vec2(32.,25.))-1.);
      ao+=.15*exp(-frame*frame*17.);
    }
    if(mat==BEARD||mat==FRAMED_BEARD){
      float edgeY=-.068+.52*max(0.,m.x*.001-.028);
      float chin=1.-smoothstep(edgeY-.014,edgeY+.004,p.y);
      float stache=spot(m,vec2(12.,-56.),vec2(25.,8.));
      float stubble=(chin+.86*stache)*(1.-spot(m,vec2(8.,-70.),vec2(23.,10.)));
      float rough=grain(p*840.)*detail;
      tint*=1.-front*stubble*vec3(.21,.16,.12)*(.88+rough*1.53);
      tint+=front*rough*.051;
    }else{
      ao+=.09*spot(m,vec2(45.,-55.),vec2(22.,10.));
      tint+=vec3(.07,.056,.05)*spot(m,vec2(39.,-20.),vec2(21.,5.))*front;
    }
    tint+=front*(cheek+spot(m,vec2(2.,-35.),vec2(14.,9.))*.63)*vec3(.055,-.049,-.046);
    occlusion=1.-front*ao;
    shine=.056;
  }else if(mat==HAIR){
    shine=.115;exponent=18.;
    dye*=.92+.055*sin((p.x+.31*p.y)*1430.)*detail;
  }else if(mat==IRIS){
    float shade=.87+.12*smoothstep(-.014,.004,-p.y);
    return dye*shade+vec3(.034)*pow(glint,72.);
  }else if(fabric){
    // Filter the weave before its period drops below two pixels. Sleeve
    // coordinates are indexed along the bend, independent of elbow angle.
    vec2 st=mat==TROUSERS||mat==SLEEVE?p.xy:vec2(p.x+.47*p.z,p.y);
    float width=mat==KNIT?.0049:.0027;
    float threads=1.-smoothstep(.21,.58,grainScale/width);
    vec2 phase=st*6.2831853/width;
    float ribs=cos(phase.x+.28*sin(phase.y*1.7));
    float twill=sin(phase.x+phase.y*.78)*sin(phase.y);
    float yarn=grain(p*655.)*detail;
    float weave=mat==KNIT?.068*ribs+.031*twill:.05*twill+.026*ribs;
    tint*=1.+threads*weave+yarn*(mat==KNIT?.13:.19);
    if(mat==KNIT)occlusion-=.18*smoothstep(.024,.081,abs(p.x))+.11*smoothstep(.4,.49,p.y);
    if(mat==WOOL)occlusion-=.13*smoothstep(.11,.209,abs(p.x));
    shine=.009;
  }else if(mat==LEATHER){shine=.093;exponent=59.;}
  if(drawn){
    // Keep broad planes of value, retaining the curved highlight on
    // faces. Filter each band in screen space as the shot pulls back.
    float aa=clamp(fwidth(keyN),.045,.17);
    float steps=.13+.43*smoothstep(.07-aa,.07+aa,keyN)
                   +.39*smoothstep(.62-aa,.62+aa,keyN);
    diff=mix(diff,steps,skin?.69:.84);
    tint=mix(vec3(1.),tint,fabric?.29:.81);
    shine*=.42;
  }
  float hemi=clamp(n.y*.5+.5,0.,1.);
  vec3 fill=mix(vec3(.39,.31,.30),vec3(.52,.53,.59),hemi);
  if(skin)fill+=vec3(.095,.067,.049);
  vec3 lit=fill+diff*vec3(.605,.562,.515);
  lit+=vec3(.18,.104,.071)*max(0.,-n.y);
  vec3 col=dye*lit*tint*max(.38,occlusion);
  if(skin)col+=vec3(.047,.014,.009)*max(0.,1.-abs(keyN)*2.5)*(1.-diff);
  col+=shine*pow(glint,exponent)*vec3(1.,.85,.72)*occlusion;
  col+=lightRim*(edge*edge*(fabric?.058:.092)+edge*grazing*.24);
  col+=vec3(1.,.68,.37)*pow(max(0.,dot(n,vec3(.91,.22,-.345))),4.)*(.047+.21*grazing);
  if(drawn){
    float ink=(1.-smoothstep(.005,skin?.205:.31,viewN))*(1.-.66*edge);
    col=mix(col,vec3(.068,.038,.047),ink*.91);
  }
  return min(vec3(1.),col);
}
`
