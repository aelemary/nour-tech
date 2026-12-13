const test = require("node:test");
const seo = require("../lib/seo");
test("Product reviews match visible ratings and keep anonymous reviewers private",()=>{
const p={id:"abc",title:"Demo",price:500,images:[]};
const rows=[5,4,4].map((rating,i)=>({rating,public_name:i===0?"Sam":null,comment:"Useful </script>",created_at:"2026-12-13T00:00:00Z"}));
const schema=seo.productSchema(p,rows);
if(schema.aggregateRating.ratingValue!==4.3||schema.aggregateRating.reviewCount!==3||schema.review.length!==1||schema.review[0].author.name!=="Sam"||schema.offers.price!==500)throw Error("rating mismatch");
if(seo.productSchema(p).aggregateRating||seo.productSchema(p,rows.slice(1)).review||seo.productSchema({...p,price:0},rows).offers)throw Error("unexpected fields");
if(!seo.renderReviews(rows).includes("4.3 / 5 ★ (3)")||seo.renderReviews(rows).includes("</script>")||seo.serializeJson(schema).includes("</script>"))throw Error("render mismatch");
});
