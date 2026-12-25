import {it,expect} from "vitest";
import {offTopic,priority} from "./industry";
it("keeps legal and media workflows visible",()=>{
 expect(offTopic("parenting-companion")).toBe(true);
 expect(offTopic("专家工作台")).toBe(true);
 expect(offTopic("育儿陪伴")).toBe(true);
 expect(offTopic("律师合同审查")).toBe(false);
 expect(priority("douyin-analysis-pay")).toBe(0);
 expect(priority("证据整理与律师普法")).toBe(0);
});