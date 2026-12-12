using System;
using System.Linq;
using System.Text.Json;
using System.Collections.Generic;
namespace System.Web.Script.Serialization {
    internal sealed class JavaScriptSerializer {
        public int MaxJsonLength {get;set;}
        static readonly JsonSerializerOptions Options=new JsonSerializerOptions{IncludeFields=true,PropertyNameCaseInsensitive=true};
        public string Serialize(object value)=>JsonSerializer.Serialize(value,Options);
        public T Deserialize<T>(string value)=>JsonSerializer.Deserialize<T>(value,Options);
        public object DeserializeObject(string value){using var doc=JsonDocument.Parse(value);return Decode(doc.RootElement);}
        static object Decode(JsonElement e)=>e.ValueKind switch {
            JsonValueKind.Object=>e.EnumerateObject().ToDictionary(x=>x.Name,x=>Decode(x.Value)),
            JsonValueKind.Array=>e.EnumerateArray().Select(Decode).ToArray(),
            JsonValueKind.String=>e.GetString(),JsonValueKind.Number=>e.GetRawText(),
            JsonValueKind.True=>true,JsonValueKind.False=>false,_=>null
        };
    }
}
